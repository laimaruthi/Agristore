// ── GST period filter ─────────────────────────────────────────────────────────
// The control for useGstPeriod. Month is first and is the default, because a
// GST return is filed per calendar month — that is the question this panel
// exists to answer.

// showSupply=false for a panel that is B2B by definition — offering a B2C
// toggle there would only be a way to make it show nothing.
export default function GstPeriodFilter({ period, idPrefix = "gst", showSupply = true }) {
  const { mode, setMode, month, setMonth, from, setFrom, to, setTo, supply, setSupply, incomplete } = period;

  const tab = (m, label) => (
    <button
      key={m}
      type="button"
      onClick={() => setMode(m)}
      aria-pressed={mode === m}
      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
        mode === m ? "bg-emerald-600 text-white" : "bg-emerald-900/30 text-emerald-400 hover:opacity-80"
      }`}
    >
      {label}
    </button>
  );

  const field = "border t-border rounded-lg px-2.5 py-1.5 text-xs";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex gap-1.5" role="group" aria-label="GST reporting period">
        {tab("month", "Month")}
        {tab("custom", "Custom range")}
        {tab("all", "All time")}
      </div>

      {mode === "month" && (
        <label className="flex items-center gap-1.5 text-xs t-muted">
          <span className="sr-only">Reporting month</span>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className={field}
            aria-label="Reporting month"
          />
        </label>
      )}

      {/* Supply type sits alongside the period: the two together are what a
          GSTR-1 line actually needs. */}
      {showSupply && (
      <div className="flex gap-1.5" role="group" aria-label="Supply type">
        {[["all", "All"], ["b2b", "B2B"], ["b2c", "B2C"]].map(([k, l]) => (
          <button key={k} type="button" onClick={() => setSupply(k)} aria-pressed={supply === k}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              supply === k ? "bg-blue-600 text-white" : "bg-emerald-900/30 text-emerald-400 hover:opacity-80"}`}>
            {l}
          </button>
        ))}
      </div>
      )}

      {mode === "custom" && (
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="date" value={from} max={to || undefined}
            onChange={(e) => setFrom(e.target.value)}
            className={field} aria-label="From date"
            id={`${idPrefix}-from`}
          />
          <span className="text-xs t-muted">to</span>
          <input
            type="date" value={to} min={from || undefined}
            onChange={(e) => setTo(e.target.value)}
            className={field} aria-label="To date"
            id={`${idPrefix}-to`}
          />
          {/* Say why the table is empty rather than letting it look like
              there were no sales. */}
          {incomplete && (
            <span className="text-xs text-amber-400">Pick both dates</span>
          )}
        </div>
      )}
    </div>
  );
}
