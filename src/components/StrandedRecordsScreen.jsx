// ── "Your records are in the other store" ────────────────────────────────────
// Shown when SQLite opens fine but is empty while IndexedDB holds a shop. The
// app has no way to notice that on its own — from its point of view the
// database opened — so without this the shop simply appears to be gone.
//
// The wording leads with where the records ARE, because the person reading it
// has just opened their till and found it empty.

import { Icon } from "./Icon";

const LABELS = {
  customers: "customers",
  items: "items",
  invoices: "invoices",
  purchases: "purchases",
  users: "users",
  activity: "activity entries",
  categories: "categories",
  companies: "companies",
  purchase_items: "purchase lines",
  purchase_categories: "purchase categories",
  store_settings: "store settings",
  batches: "stock batches",
};

/**
 * @param {object} found     from findStrandedRecords()
 * @param {() => void} onImport
 * @param {() => void} onSkip
 * @param {boolean} busy
 * @param {string|null} error
 */
export default function StrandedRecordsScreen({ found, onImport, onSkip, busy, error }) {
  const headline = found.tables
    .filter((t) => ["customers", "items", "invoices", "purchases"].includes(t.table))
    .map((t) => `${t.missing} ${LABELS[t.table] || t.table}`);

  return (
    <div className="min-h-screen flex items-center justify-center app-bg p-4">
      <div className="card w-full max-w-xl p-8">
        <div className="flex items-start gap-3 mb-5">
          <span className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 bg-amber-600 text-white">
            <Icon name="database" size={22} />
          </span>
          <div>
            <h1 className="text-2xl font-bold t-primary leading-tight">
              Your records are in the old storage
            </h1>
            <p className="t-secondary mt-1">
              Nothing has been lost — they just need moving into the shop database.
            </p>
          </div>
        </div>

        <div className="rounded-xl border t-border t-input-bg p-4 mb-5">
          <p className="text-sm t-secondary mb-2">
            An earlier version of AgriStore could save to a temporary store when it
            could not open the shop database. This computer has records there:
          </p>
          <p className="text-sm font-semibold t-primary">
            {headline.length ? headline.join(" · ") : `${found.totalMissing} records`}
          </p>
        </div>

        <p className="text-sm t-muted mb-5">
          Importing <strong className="t-secondary">adds</strong> these records to the shop
          database. Nothing already there is changed or removed, so this is safe to run.
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-xl border border-red-600/40 bg-red-900/10">
            <p className="text-sm t-primary font-semibold mb-0.5">The import did not finish</p>
            <p className="text-xs t-secondary break-all">{error}</p>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onImport}
            disabled={busy}
            className="px-5 py-2.5 rounded-xl t-btn-grad text-white font-semibold
                       transition-all hover:opacity-90 active:scale-[.98] disabled:opacity-50"
          >
            {busy ? (
              <span className="flex items-center justify-center gap-2">
                <span className="spinner-ring" aria-hidden="true" /> Importing…
              </span>
            ) : `Import ${found.totalMissing} records`}
          </button>
          <button
            type="button"
            onClick={onSkip}
            disabled={busy}
            className="px-4 py-2.5 rounded-xl border t-border t-muted text-sm
                       transition-all hover:opacity-80 active:scale-95 disabled:opacity-50"
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
