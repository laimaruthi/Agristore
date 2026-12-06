// ── Page summary strip ────────────────────────────────────────────────────────
// The row of figures that opens a list page: "is anything wrong here?" before
// the table answers "what exactly?".
//
// Shared by Customers, Items, Invoices, Purchase History, Other Expenses and
// Reports so the six cannot drift apart in spacing, type or colour.
//
// Two rules the tiles follow:
//
//  • A tile that needs attention gets a BORDER, not a fill. One filled tile in
//    a row of outlined ones reads as "selected" rather than "urgent".
//  • A delta is shown only when it can be derived from dated records the app
//    actually stores. Stock value has no history, so there is no honest
//    percentage to put on it, and inventing one would place a made-up figure
//    beside real money. Those tiles simply carry no delta.

import CountUp from "./CountUp";

/**
 * @param {Array<{
 *   label: string,
 *   value: number|string,
 *   format?: (n:number)=>string,
 *   sub?: string,
 *   delta?: {text: string, tone: 'up'|'down'|'flat'}|null,
 *   alert?: boolean,
 *   countUp?: boolean,
 * }>} tiles
 */
export default function PageStats({ tiles = [], label = "Summary" }) {
  const shown = tiles.filter(Boolean);
  if (!shown.length) return null;

  return (
    <section
      className="cv-metrics"
      style={{ "--cv-n": shown.length }}
      aria-label={label}
    >
      {shown.map((t) => (
        <div key={t.label} className={`cv-metric${t.alert ? " is-alert" : ""}`}>
          <span className="cv-metric-label">{t.label}</span>

          {/* A string value (a name, a date) is not something to count up to. */}
          {typeof t.value === "number" && t.countUp !== false ? (
            <CountUp value={t.value} format={t.format} className="cv-metric-v" />
          ) : (
            <span className="cv-metric-v">
              {typeof t.value === "number" && t.format ? t.format(t.value) : t.value}
            </span>
          )}

          <div className="cv-metric-foot">
            <span className="cv-metric-sub">{t.sub}</span>
            {t.delta && (
              <span className={`cv-delta is-${t.delta.tone}`}>{t.delta.text}</span>
            )}
          </div>
        </div>
      ))}
    </section>
  );
}
