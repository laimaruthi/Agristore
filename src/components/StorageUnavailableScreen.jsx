// ── The database could not be opened ─────────────────────────────────────────
// Replaces a silent swap to an empty IndexedDB store. What that looked like
// from the counter: the shop opens, every customer and invoice is gone, and
// nothing explains why — while agristore.db sits on disk, intact.
//
// The job of this screen is to stop work and make the problem reportable, so
// it leads with the one thing that is actually reassuring (the records are
// still on this computer) and gives the two facts support will ask for: the
// file path and the reason.

import { Icon } from "./Icon";

/**
 * @param {string|null} detail   why SQLite would not open
 * @param {string|null} dbPath   where the shop's database lives
 * @param {() => void} onRetry
 * @param {() => void} [onContinueDegraded]  explicit, informed escape hatch
 */
export default function StorageUnavailableScreen({ detail, dbPath, onRetry, onContinueDegraded }) {
  return (
    <div className="min-h-screen flex items-center justify-center app-bg p-4">
      <div className="card w-full max-w-xl p-8">
        <div className="flex items-start gap-3 mb-5">
          <span className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 bg-red-600 text-white">
            <Icon name="warning" size={22} />
          </span>
          <div>
            <h1 className="text-2xl font-bold t-primary leading-tight">
              The shop database could not be opened
            </h1>
            <p className="t-secondary mt-1">
              AgriStore has stopped so that nothing is entered in the wrong place.
            </p>
          </div>
        </div>

        <div className="rounded-xl border t-border t-input-bg p-4 mb-5">
          <p className="text-sm t-primary font-semibold mb-1">Your records are safe.</p>
          <p className="text-sm t-secondary">
            Nothing has been deleted. The database file is still on this computer — AgriStore
            simply cannot read it right now. <strong className="t-primary">Do not enter any
            sales or invoices</strong> until this is fixed; anything typed now would not be saved
            to it.
          </p>
        </div>

        <dl className="space-y-3 mb-6">
          {dbPath && (
            <div>
              <dt className="text-[11px] uppercase tracking-wide t-muted mb-1">Database file</dt>
              <dd><code className="text-xs font-mono t-secondary break-all select-all">{dbPath}</code></dd>
            </div>
          )}
          {detail && (
            <div>
              <dt className="text-[11px] uppercase tracking-wide t-muted mb-1">Reason</dt>
              <dd><code className="text-xs font-mono t-secondary break-all select-all">{detail}</code></dd>
            </div>
          )}
        </dl>

        <p className="text-sm t-muted mb-5">
          Common causes: antivirus has quarantined part of the app, the file is open in another
          program, the folder's permissions changed, or an update did not finish. Restarting the
          computer resolves most of them. Send the two lines above to support if it persists.
        </p>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onRetry}
            className="px-5 py-2.5 rounded-xl t-btn-grad text-white font-semibold
                       transition-all hover:opacity-90 active:scale-[.98]"
          >
            Try again
          </button>
          {onContinueDegraded && (
            // Deliberately plain, deliberately last, and deliberately worded
            // as a loss rather than an option. It exists for the machine that
            // has genuinely only ever had browser storage and still needs to
            // reach the records it does have.
            <button
              type="button"
              onClick={onContinueDegraded}
              className="px-4 py-2.5 rounded-xl border t-border t-muted text-sm
                         transition-all hover:opacity-80 active:scale-95"
            >
              Open without the shop database
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
