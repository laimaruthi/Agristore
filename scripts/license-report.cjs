// ── Licence status page ───────────────────────────────────────────────────────
//   node scripts/license-report.cjs            -> license-keys/license-status.html
//   node scripts/license-report.cjs --json     -> machine-readable summary
//
// Reads the issuance ledger and renders one row per MACHINE, worst first, so
// the first thing on the page is whatever needs a renewal today. Self-
// contained: the data is embedded, nothing is fetched, and it opens from the
// filesystem. It contains customer names and machine fingerprints — treat it
// the way you treat the private key.

const fs = require('fs');
const path = require('path');
const { readLedger, summarise, LEDGER_PATH } = require('./license-ledger.cjs');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const fmtDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
};

const STATUS = {
  expired:  { label: 'Expired',  hint: 'needs a renewal key' },
  expiring: { label: 'Expiring', hint: 'renew this week' },
  active:   { label: 'Active',   hint: '' },
  lifetime: { label: 'Lifetime', hint: 'no expiry' },
};

const daysText = (m) => {
  if (m.status === 'lifetime') return 'never expires';
  if (m.daysLeft < 0) return `${Math.abs(m.daysLeft)} day${Math.abs(m.daysLeft) === 1 ? '' : 's'} ago`;
  if (m.daysLeft === 0) return 'today';
  return `in ${m.daysLeft} day${m.daysLeft === 1 ? '' : 's'}`;
};

function render(summary) {
  const { machines, totals, generatedAt } = summary;

  const rows = machines.map((m) => {
    // The page cannot sign anything — the private key is not here and must
    // never be. What it CAN do is hand over the exact command to re-issue,
    // already filled in, which is the whole of "activation control" that is
    // safe to put on a page.
    const cmd = `node generate-license.cjs ${m.machineId} "${m.storeName}" 365`
      + (m.machineName ? ` --machine "${m.machineName}"` : '');
    return `
      <tr class="s-${esc(m.status)}">
        <td>
          <div class="store">${esc(m.storeName)}</div>
          ${m.machineName ? `<div class="sub">${esc(m.machineName)}</div>` : ''}
          ${m.customer ? `<div class="sub">${esc(m.customer)}</div>` : ''}
        </td>
        <td><code class="mid" title="${esc(m.machineId)}">${esc(m.machineId.slice(0, 16))}${m.machineId.length > 16 ? '…' : ''}</code></td>
        <td>${esc(m.plan)}</td>
        <td class="num">${esc(fmtDate(m.issuedAt))}</td>
        <td class="num">${esc(fmtDate(m.expiryDate))}</td>
        <td class="num">${esc(daysText(m))}</td>
        <td><span class="pill p-${esc(m.status)}">${esc(STATUS[m.status].label)}</span></td>
        <td class="num">${m.issuances > 1 ? `${m.issuances} keys` : '1 key'}</td>
        <td><button class="copy" data-cmd="${esc(cmd)}">Re-issue…</button></td>
      </tr>`;
  }).join('');

  const empty = `<tr><td colspan="9" class="empty">
      No keys recorded yet. The ledger starts filling the next time
      <code>generate-license.cjs</code> issues one.
    </td></tr>`;

  const stat = (n, label, cls = '') =>
    `<div class="stat ${cls}"><div class="n">${n}</div><div class="l">${label}</div></div>`;

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>AgriStore Licences</title>
<style>
  :root {
    --bg:#f7f8f6; --card:#ffffff; --ink:#15231a; --ink2:#4a5b50; --muted:#788a7f;
    --line:#dfe5e0; --accent:#0f7a52;
    --expired:#b4232a; --expiring:#9a5b06; --active:#0f7a52; --lifetime:#3f5a8f;
  }
  @media (prefers-color-scheme: dark) {
    :root { --bg:#0d140f; --card:#141d17; --ink:#e9f2ec; --ink2:#a9bdb1; --muted:#7e978a;
            --line:#27342c; --accent:#4ad295;
            --expired:#ff8b8b; --expiring:#f0b45e; --active:#4ad295; --lifetime:#9bb7ea; }
  }
  * { box-sizing:border-box }
  body { margin:0; padding:32px 20px 64px; background:var(--bg); color:var(--ink);
         font:15px/1.5 ui-sans-serif,-apple-system,"Segoe UI",Roboto,sans-serif; }
  .wrap { max-width:1100px; margin:0 auto }
  h1 { font-size:24px; margin:0 0 4px; letter-spacing:-.01em }
  .meta { color:var(--muted); font-size:13px; margin-bottom:24px }
  .stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(130px,1fr)); gap:10px; margin-bottom:22px }
  .stat { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:14px 16px }
  .stat .n { font-size:26px; font-weight:700; font-variant-numeric:tabular-nums; line-height:1.1 }
  .stat .l { font-size:12px; color:var(--muted); margin-top:3px }
  .stat.warn .n { color:var(--expiring) } .stat.bad .n { color:var(--expired) }
  .tablewrap { background:var(--card); border:1px solid var(--line); border-radius:14px; overflow-x:auto }
  table { width:100%; border-collapse:collapse; font-size:14px; min-width:860px }
  th { text-align:left; font-size:11px; letter-spacing:.07em; text-transform:uppercase;
       color:var(--muted); font-weight:700; padding:12px 14px; border-bottom:1px solid var(--line); white-space:nowrap }
  td { padding:12px 14px; border-bottom:1px solid var(--line); vertical-align:top }
  tr:last-child td { border-bottom:0 }
  td.num { font-variant-numeric:tabular-nums; white-space:nowrap }
  .store { font-weight:600 }
  .sub { color:var(--muted); font-size:12.5px }
  code.mid { font-size:12px; color:var(--ink2); word-break:break-all }
  .pill { display:inline-block; padding:2px 9px; border-radius:999px; font-size:12px; font-weight:700;
          border:1px solid currentColor }
  .p-expired { color:var(--expired) } .p-expiring { color:var(--expiring) }
  .p-active { color:var(--active) }  .p-lifetime { color:var(--lifetime) }
  .copy { font:inherit; font-size:12.5px; padding:5px 10px; border-radius:8px; cursor:pointer;
          border:1px solid var(--line); background:transparent; color:var(--ink2); white-space:nowrap }
  .copy:hover { border-color:var(--accent); color:var(--accent) }
  .copy:focus-visible { outline:2px solid var(--accent); outline-offset:2px }
  .empty { color:var(--muted); text-align:center; padding:36px 14px }
  .note { margin-top:20px; font-size:13px; color:var(--muted); line-height:1.6 }
  .note strong { color:var(--ink2) }
</style></head>
<body><div class="wrap">
  <h1>AgriStore licences</h1>
  <p class="meta">${esc(totals.keysIssued)} key${totals.keysIssued === 1 ? '' : 's'} issued to
     ${esc(totals.machines)} machine${totals.machines === 1 ? '' : 's'} ·
     built ${esc(fmtDate(generatedAt))} from the issuance ledger</p>

  <div class="stats">
    ${stat(totals.machines, 'machines')}
    ${stat(totals.active, 'active')}
    ${stat(totals.expiring, 'expiring ≤7 days', totals.expiring ? 'warn' : '')}
    ${stat(totals.expired, 'expired', totals.expired ? 'bad' : '')}
    ${stat(totals.lifetime, 'lifetime')}
  </div>

  <div class="tablewrap"><table>
    <thead><tr>
      <th>Store / machine</th><th>Machine ID</th><th>Plan</th>
      <th>Issued</th><th>Expires</th><th>Expiry</th><th>Status</th><th>Keys</th><th></th>
    </tr></thead>
    <tbody>${rows || empty}</tbody>
  </table></div>

  <p class="note">
    This is an <strong>issuance</strong> record, not an install record: it knows every key
    that was signed, and nothing about whether a machine is still switched on. The app is
    offline by design and never reports back.<br>
    <strong>Re-issue</strong> copies a ready-made command — keys can only be signed where the
    private key lives, never from this page.<br>
    Contains customer names and machine fingerprints. Keep it beside the signing key; if it
    goes to GitHub, it goes to a <strong>private</strong> repository.
  </p>
</div>
<script>
  document.querySelectorAll('.copy').forEach(function (b) {
    b.addEventListener('click', function () {
      var cmd = b.getAttribute('data-cmd');
      navigator.clipboard.writeText(cmd).then(function () {
        var was = b.textContent; b.textContent = 'Copied';
        setTimeout(function () { b.textContent = was; }, 1400);
      }, function () {
        window.prompt('Copy this command:', cmd);
      });
    });
  });
</script>
</body></html>`;
}

if (require.main === module) {
  const ledger = readLedger();
  const summary = summarise(ledger);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    const out = path.join(path.dirname(LEDGER_PATH), 'license-status.html');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, render(summary));
    const { totals } = summary;
    console.log(`\n  📊 ${out}`);
    console.log(`     ${totals.machines} machines · ${totals.active} active · ${totals.expiring} expiring · ${totals.expired} expired\n`);
  }
}

module.exports = { render };
