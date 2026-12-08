// ── Backups must actually exist when we say they do ──────────────────────────
//   npm run verify:backups
//
// Run against real SQLite, like verify-migrations.cjs, because the bug this
// guards is in the boundary with better-sqlite3 and cannot be reproduced with
// a mock.
//
// What went wrong: db.backup() is ASYNCHRONOUS and createBackup() ignored
// that. It returned { success: true } on the same tick, so:
//   • the file did not exist yet when the caller was told it did; and
//   • a backup that failed outright still reported success, the real error
//     surfacing later as an unhandled rejection nobody listened for.
//
// The second is what makes it serious. The pre-update backup — the single most
// important copy the app ever takes, immediately before the shop is replaced
// by a different build — logged a tick and then the app quit to install. The
// copy could be absent or half-written and the logs would say it was fine.

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agristore-backup-'));
process.env.AGRISTORE_DB_PATH = path.join(tmp, 'source.db');

const db = require('../electron/database.cjs');
const Database = require('better-sqlite3');

let passed = 0, failed = 0;
const check = (name, fn) => {
  try { fn(); console.log(`  ✅ ${name}`); passed++; }
  catch (e) { console.log(`  ❌ ${name}\n     ${e.message}`); failed++; }
};

// Any unhandled rejection here is itself the bug: the old code produced one
// for every failed backup.
const rejections = [];
process.on('unhandledRejection', (e) => rejections.push(e && e.message));

// A verifier that dies half way must not look like one that passed. Without
// this, the very mutation these checks exist to catch — dropping the await —
// made the script throw on the missing file and exit 0.
const die = (where) => (e) => {
  console.log(`\n❌ verification aborted (${where}): ${e && e.message}\n`);
  process.exit(1);
};
process.on('uncaughtException', die('uncaught'));

(async () => {
  console.log('\n🗄️  Backup verification\n');

  db.initDatabase();
  // Shaped exactly as App.jsx persists it — the storeInfo object spread with
  // id 'main'. Known columns are mapped; everything else (theme, btnStyle,
  // the backdrop choices) rides in the managed `data` column. Writing a raw
  // `data` key here instead would collide with that column and silently drop
  // the content, which is how this check first failed.
  db.putAll('store_settings', [{
    id: 'main', name: 'Verify Shop', gstNumber: '33ABCDE1234F1Z5', phone: '9876543210',
    theme: 'golden_hour', btnStyle: 'glass', accentMode: 'electric', bgPattern: 'weave',
  }]);
  db.putAll('customers', [{ id: 'c1', name: 'Alpha' }, { id: 'c2', name: 'Beta' }]);
  db.putAll('items', [{ id: 'i1', name: 'Urea' }]);

  const out = path.join(tmp, 'backup.db');
  const result = await db.createBackup(out);

  check('reports success for a backup that worked', () => {
    assert.strictEqual(result.success, true, JSON.stringify(result));
  });

  check('the file exists by the time it resolves', () => {
    // The whole point. This failed before: the promise was never awaited, so
    // callers raced a file that was still being written.
    assert.ok(fs.existsSync(out), 'backup file missing when createBackup resolved');
    assert.ok(fs.statSync(out).size > 0, 'backup file is empty');
  });

  const copy = new Database(out, { readonly: true });

  check('captures the whole database, not just the data tables', () => {
    const tables = copy.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
    assert.ok(tables.length >= 10, `only ${tables.length} tables captured`);
  });

  check('includes store settings, in full', () => {
    // A backup that restores the records but loses the shop name, GST number,
    // theme and layout is not a backup of the shop. Checked against the whole
    // row, so both the mapped columns and the overflow `data` are covered.
    const rows = copy.prepare('SELECT * FROM store_settings').all();
    assert.strictEqual(rows.length, 1, 'store_settings not captured');
    const blob = JSON.stringify(rows[0]);
    for (const expected of ['Verify Shop', '33ABCDE1234F1Z5', 'golden_hour', 'glass', 'electric', 'weave']) {
      assert.ok(blob.includes(expected), `store settings lost "${expected}"`);
    }
  });

  check('is a faithful copy of the records', () => {
    assert.strictEqual(copy.prepare('SELECT COUNT(*) c FROM customers').get().c, 2);
    assert.strictEqual(copy.prepare('SELECT COUNT(*) c FROM items').get().c, 1);
  });

  check('carries the schema version, so a restore is not mistaken for a legacy database', () => {
    const src = new Database(process.env.AGRISTORE_DB_PATH, { readonly: true });
    assert.strictEqual(copy.pragma('user_version')[0].user_version, src.pragma('user_version')[0].user_version);
    src.close();
  });

  check('restores as a usable database', () => {
    assert.strictEqual(copy.pragma('integrity_check')[0].integrity_check, 'ok');
  });

  copy.close();

  // ── The failure path ──────────────────────────────────────────────────────
  const bad = await db.createBackup(path.join(tmp, 'no-such-dir', 'x.db'));

  check('reports failure when the backup could not be written', () => {
    // This returned { success: true } before, which is how a missing backup
    // got a tick in the log immediately before the app quit to install.
    assert.strictEqual(bad.success, false, `expected failure, got ${JSON.stringify(bad)}`);
    assert.ok(bad.error, 'no error message on the failed result');
  });

  await new Promise((r) => setTimeout(r, 300));   // let any stray rejection land

  check('fails without leaving an unhandled rejection behind', () => {
    assert.deepStrictEqual(rejections, [], `unhandled: ${rejections.join('; ')}`);
  });

  console.log(`\n${failed ? '❌ FAILURES' : '✅ ALL PASS'}  ${passed} passed, ${failed} failed\n`);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) { /* temp dir */ }
  process.exit(failed ? 1 : 0);
})().catch(die('run'));
