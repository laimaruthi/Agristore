// ── Backfill the ledger from the key files already on disk ───────────────────
//   node scripts/license-backfill.cjs [--dry]
//
// Keys were issued before there was anywhere to write them down; the only
// record is the license_*.txt file each run left behind. This reads those and
// seeds the ledger, so the status page opens with the real history rather than
// empty. Safe to run twice: a record is keyed by its source file and skipped
// if it is already there.
//
// What it cannot recover: the plan (the older files do not state one — they
// are named from their expiry instead), the machine NAME, and the key itself
// on the oldest files, which used the pre-v2 short format.

const fs = require('fs');
const path = require('path');
const { readLedger, appendRecord, derivePlan, fingerprint, LEDGER_PATH } = require('./license-ledger.cjs');

const ROOT = path.join(__dirname, '..');
const field = (text, label) => {
  const m = text.match(new RegExp(`^${label}:\\s*(.+)$`, 'm'));
  return m ? m[1].trim() : null;
};

const files = fs.readdirSync(ROOT).filter((f) => /^license_.*\.txt$/.test(f)).sort();
const existing = new Set(readLedger().map((r) => r.keyFile));
const dry = process.argv.includes('--dry');

let added = 0, skipped = 0;
for (const file of files) {
  if (existing.has(file)) { skipped++; continue; }
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const machineId = field(text, 'Machine ID');
  const issuedAt = field(text, 'Generated');
  if (!machineId || !issuedAt) { console.warn(`  ⚠ ${file}: no machine ID or date — skipped`); continue; }

  const expiresRaw = field(text, 'Expires');
  // "Never (lifetime)" is the generator's own wording for an unlimited key.
  const expiryDate = !expiresRaw || /never/i.test(expiresRaw) ? null : new Date(expiresRaw).toISOString();
  const key = field(text, 'LICENSE KEY') || (text.split(/LICENSE KEY:\s*/)[1] || '').trim().split('\n')[0];

  const record = {
    machineId: machineId.toUpperCase(),
    machineName: null,
    storeName: field(text, 'Store Name') || '—',
    customer: null,
    plan: field(text, 'Plan') || derivePlan(expiryDate ? Math.ceil((new Date(expiryDate) - new Date(issuedAt)) / 86400000) : null),
    validityDays: expiryDate ? Math.ceil((new Date(expiryDate) - new Date(issuedAt)) / 86400000) : null,
    issuedAt: new Date(issuedAt).toISOString(),
    expiryDate,
    keyFile: file,
    keyFingerprint: key ? fingerprint(key) : null,
    backfilled: true,
  };

  if (dry) console.log(`  + ${record.storeName} · ${record.machineId} · ${record.plan}`);
  else appendRecord(record);
  added++;
}

console.log(`\n  ${dry ? 'Would add' : 'Added'} ${added}, skipped ${skipped} already recorded.`);
if (!dry && added) console.log(`  Ledger: ${path.relative(ROOT, LEDGER_PATH)} — run \`npm run licenses\` to rebuild the page.\n`);
