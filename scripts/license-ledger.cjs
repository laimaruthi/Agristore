// ── Licence ledger ────────────────────────────────────────────────────────────
// The app never phones home — licences are signed offline and verified offline,
// and that is deliberate. The cost is that nothing, anywhere, knows how many
// machines are running AgriStore.
//
// This closes the gap from the only side that can be closed without telemetry:
// the issuing side. Every key the generator signs is also written down here, so
// the vendor has a record of what was issued, to which machine, on what plan,
// and when it runs out. It is an ISSUANCE record, not an install record — it
// cannot tell you a machine was wiped, and it will not notice a customer who
// never activated. Anything stronger than that requires the app to report in.
//
// What it holds is customer data: store names, machine fingerprints, contact
// labels. license-keys/ is gitignored for the same reason the private key is.
// If this goes to GitHub it goes to a PRIVATE repository.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const LEDGER_DIR = path.join(__dirname, '..', 'license-keys');
const LEDGER_PATH = path.join(LEDGER_DIR, 'ledger.json');

/** Days are the only thing older keys recorded, so the plan is named from them. */
function derivePlan(validityDays) {
  const d = validityDays == null || validityDays === '' ? null : Number(validityDays);
  if (d == null || Number.isNaN(d)) return 'Lifetime';
  if (d <= 0) return 'Expired on issue';
  if (d <= 14) return `Trial (${d} days)`;
  if (d <= 31) return 'Monthly';
  if (d <= 186) return 'Half-yearly';
  if (d <= 400) return 'Annual';
  return `${d} days`;
}

/** A key is identified without being stored: a leak of the ledger is not a leak of keys. */
function fingerprint(licenseKey) {
  return crypto.createHash('sha256').update(String(licenseKey)).digest('hex').slice(0, 12);
}

function readLedger(file = LEDGER_PATH) {
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    // A missing ledger is the normal first run. A CORRUPT one is not, and
    // silently starting a new list would throw away every past issuance.
    if (e.code === 'ENOENT') return [];
    throw new Error(`Licence ledger at ${file} is unreadable (${e.message}). Fix or move it before issuing more keys.`);
  }
}

/**
 * Append one issuance. Writes through a temp file and renames, so an
 * interrupted write cannot leave a half-serialised ledger behind — this file
 * is the only record there is.
 */
function appendRecord(record, file = LEDGER_PATH) {
  const ledger = readLedger(file);
  ledger.push(record);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(ledger, null, 2) + '\n');
  fs.renameSync(tmp, file);
  return ledger;
}

const DAY = 86400000;

/**
 * One row per MACHINE, carrying its most recent key. A renewal is a new
 * issuance against the same machine, so the raw list double-counts; the page
 * is meant to answer "how many machines", not "how many keys".
 */
function summarise(ledger, now = new Date()) {
  const byMachine = new Map();
  for (const r of ledger) {
    const key = String(r.machineId || '').toUpperCase();
    if (!byMachine.has(key)) byMachine.set(key, []);
    byMachine.get(key).push(r);
  }

  const machines = [...byMachine.entries()].map(([machineId, records]) => {
    const sorted = [...records].sort((a, b) => new Date(a.issuedAt) - new Date(b.issuedAt));
    const latest = sorted[sorted.length - 1];
    const expiry = latest.expiryDate ? new Date(latest.expiryDate) : null;
    const daysLeft = expiry ? Math.ceil((expiry - now) / DAY) : null;
    const status = !expiry ? 'lifetime'
      : daysLeft < 0 ? 'expired'
      : daysLeft <= 7 ? 'expiring'
      : 'active';
    return {
      machineId,
      machineName: latest.machineName || null,
      storeName: latest.storeName || '—',
      customer: latest.customer || null,
      plan: latest.plan || derivePlan(latest.validityDays),
      issuedAt: latest.issuedAt,
      expiryDate: latest.expiryDate || null,
      daysLeft,
      status,
      issuances: sorted.length,
      firstIssuedAt: sorted[0].issuedAt,
    };
  });

  // Whatever needs attention first: expired, then nearly expired, then the rest.
  const rank = { expired: 0, expiring: 1, active: 2, lifetime: 3 };
  machines.sort((a, b) => rank[a.status] - rank[b.status]
    || (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity)
    || String(a.storeName).localeCompare(String(b.storeName)));

  const count = (s) => machines.filter((m) => m.status === s).length;
  return {
    machines,
    totals: {
      machines: machines.length,
      keysIssued: ledger.length,
      active: count('active'),
      expiring: count('expiring'),
      expired: count('expired'),
      lifetime: count('lifetime'),
    },
    generatedAt: now.toISOString(),
  };
}

module.exports = { LEDGER_PATH, derivePlan, fingerprint, readLedger, appendRecord, summarise };
