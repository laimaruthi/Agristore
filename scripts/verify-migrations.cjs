// ── Migration verification ────────────────────────────────────────────────────
// Exercises the real migration path against real SQLite files. Cannot run
// under vitest: better-sqlite3 is compiled for Electron's ABI, not the system
// node's, so it is run through Electron in node mode.
//
//   npm run verify:migrations
//
// Covers the four states a database can be in when the app opens it: brand
// new, legacy (unversioned, missing columns, rows present), already current,
// and written by a build newer than this one.

const path = require('path'), fs = require('fs');
const ROOT = process.cwd();
const Database = require(path.join(ROOT, 'node_modules/better-sqlite3'));

let pass = 0, fail = 0;
const ok  = (m) => { console.log('  ✅ ' + m); pass++; };
const bad = (m) => { console.log('  ❌ ' + m); fail++; };
const eq  = (a, b, m) => (a === b ? ok(`${m} (${a})`) : bad(`${m}: expected ${b}, got ${a}`));

const tmp = (n) => {
  const p = `/tmp/mig-${n}-${Date.now()}.db`;
  for (const s of ['', '-wal', '-shm']) { try { fs.unlinkSync(p + s); } catch {} }
  return p;
};
const freshDb = () => { delete require.cache[require.resolve(path.join(ROOT, 'electron/database.cjs'))]; return require(path.join(ROOT, 'electron/database.cjs')); };

// ── 1. A brand-new database ────────────────────────────────────────────────
console.log('\n1. fresh database');
{
  const p = tmp('fresh');
  process.env.AGRISTORE_DB_PATH = p;
  const db = freshDb();
  db.initDatabase();
  eq(db.getSchemaVersion(), db.SCHEMA_VERSION, 'stamped at the current version');
  const raw = new Database(p, { readonly: true });
  eq(raw.pragma('user_version', { simple: true }), db.SCHEMA_VERSION, 'marker is in the file header');
  const cols = raw.prepare("PRAGMA table_info(items)").all().map(c => c.name);
  cols.includes('data') ? ok('items.data column present') : bad('items.data missing');
  raw.close(); db.closeDatabase();
}

// ── 2. A LEGACY database: version 0, missing the `data` column ─────────────
console.log('\n2. legacy database (user_version 0, no data column, rows present)');
{
  const p = tmp('legacy');
  const seed = new Database(p);
  seed.exec(`CREATE TABLE customers (id TEXT PRIMARY KEY, name TEXT, created_at INTEGER, updated_at INTEGER, deleted INTEGER)`);
  seed.prepare("INSERT INTO customers (id,name) VALUES (?,?)").run('c1', 'Murugan');
  seed.prepare("INSERT INTO customers (id,name) VALUES (?,?)").run('c2', 'Selvam');
  eq(seed.pragma('user_version', { simple: true }), 0, 'starts unversioned');
  seed.close();

  process.env.AGRISTORE_DB_PATH = p;
  const db = freshDb();
  db.initDatabase();
  eq(db.getSchemaVersion(), db.SCHEMA_VERSION, 'upgraded and stamped');

  const raw = new Database(p, { readonly: true });
  const cols = raw.prepare("PRAGMA table_info(customers)").all().map(c => c.name);
  cols.includes('data') ? ok('data column added by the migration') : bad('data column NOT added');
  eq(raw.prepare("SELECT COUNT(*) n FROM customers").get().n, 2, 'existing rows survived');
  eq(raw.prepare("SELECT name FROM customers WHERE id='c1'").get().name, 'Murugan', 'row contents intact');
  raw.close(); db.closeDatabase();
}

// ── 3. Re-opening an already-migrated database ─────────────────────────────
console.log('\n3. second launch (already current)');
{
  const p = tmp('again');
  process.env.AGRISTORE_DB_PATH = p;
  let db = freshDb(); db.initDatabase();
  db.put('customers', { id: 'x1', name: 'Kannan' });
  const before = new Database(p, { readonly: true });
  const mtimeCols = before.prepare("PRAGMA table_info(customers)").all().length;
  before.close(); db.closeDatabase();

  db = freshDb(); db.initDatabase();
  eq(db.getSchemaVersion(), db.SCHEMA_VERSION, 'version unchanged');
  const raw = new Database(p, { readonly: true });
  eq(raw.prepare("PRAGMA table_info(customers)").all().length, mtimeCols, 'schema untouched on re-open');
  eq(raw.prepare("SELECT COUNT(*) n FROM customers").get().n, 1, 'data untouched on re-open');
  raw.close(); db.closeDatabase();
}

// ── 4. A database from a NEWER build ───────────────────────────────────────
console.log('\n4. database written by a newer build (user_version ahead)');
{
  const p = tmp('newer');
  process.env.AGRISTORE_DB_PATH = p;
  let db = freshDb(); db.initDatabase();
  db.put('customers', { id: 'n1', name: 'Future Buyer' });
  db.closeDatabase();

  const bump = new Database(p); bump.pragma('user_version = 99'); bump.close();

  const warnings = [];
  const realWarn = console.warn;
  console.warn = (...a) => warnings.push(a.join(' '));
  db = freshDb();
  db.initDatabase();
  console.warn = realWarn;

  eq(db.getSchemaVersion(), 99, 'version left alone, not downgraded');
  warnings.some(w => /NEWER than this build/.test(w)) ? ok('warns loudly') : bad('no warning issued');
  const raw = new Database(p, { readonly: true });
  eq(raw.prepare("SELECT COUNT(*) n FROM customers").get().n, 1, 'data not touched');
  raw.close(); db.closeDatabase();
}

console.log(`\n${fail === 0 ? '✅ ALL PASS' : '❌ FAILURES'}  ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
