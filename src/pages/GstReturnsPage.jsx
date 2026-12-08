/**
 * GST Returns — prepares GSTR-1 and GSTR-3B for a month.
 *
 * The page is deliberately in two halves. The top half is everything that
 * would make the return WRONG, stated before any figure is shown; the bottom
 * half is the figures themselves. A filing screen that leads with totals
 * invites you to copy them across without looking, and the mistakes this
 * catches — a sale to another state billed as CGST/SGST, a missing HSN code —
 * are not ones the portal will catch for you.
 *
 * Nothing here contacts the GST portal. See src/utils/gstReturns.js for why.
 */
import { useMemo } from "react";
import { Badge, Btn, useToast } from "../components/UIComponents";
import GstPeriodFilter from "../components/GstPeriodFilter";
import { useGstPeriod } from "../hooks/useGstPeriod";
import { fmtCurrency, isValidGstin, hasGstin, stateCodeToName, exportCSV } from "../utils/helpers";
import {
  gstr1, gstr3b,
  B2B_HEADERS, b2bCsvRows, B2CS_HEADERS, b2csCsvRows,
  HSN_HEADERS, hsnCsvRows, DOCS_HEADERS, docsCsvRows,
  GSTR3B_HEADERS, gstr3bCsvRows,
} from "../utils/gstReturns";

function Card({ title, right, children }) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="text-sm font-bold text-emerald-100">{title}</div>
        {right}
      </div>
      {children}
    </div>
  );
}

/** A single readiness check. `ok` is pass; anything else needs a human. */
function Check({ ok, label, detail }) {
  return (
    <li className="flex items-start gap-2.5 py-1.5">
      <span className={`mt-0.5 shrink-0 w-4 text-center font-bold ${ok ? "text-emerald-400" : "text-amber-400"}`}>
        {ok ? "✓" : "!"}
      </span>
      <span className="text-sm">
        <span className={ok ? "text-emerald-200" : "text-amber-300 font-semibold"}>{label}</span>
        {detail && <span className="block text-xs t-muted mt-0.5">{detail}</span>}
      </span>
    </li>
  );
}

function Money({ v, bold }) {
  return <span className={`tabular-nums ${bold ? "font-bold text-emerald-300" : "text-emerald-200"}`}>{fmtCurrency(v)}</span>;
}

export default function GstReturnsPage({ invoices = [], purchases = [], customers = [], items = [], storeInfo = {} }) {
  const showToast = useToast();
  // No supply toggle: a return needs B2B and B2C together, and filtering one
  // out would produce a figure that is simply short.
  const period = useGstPeriod("month");

  const periodInvoices = useMemo(
    () => (invoices || []).filter((i) => period.inPeriod(i?.date)),
    [invoices, period]
  );
  const periodPurchases = useMemo(
    () => (purchases || []).filter((p) => period.inPeriod(p?.date)),
    [purchases, period]
  );

  const stateCode = storeInfo?.stateCode || "33";
  const r1 = useMemo(
    () => gstr1(periodInvoices, customers, { stateCode, items }),
    [periodInvoices, customers, stateCode, items]
  );
  const r3b = useMemo(() => gstr3b(periodInvoices, periodPurchases), [periodInvoices, periodPurchases]);

  // A buyer GSTIN that was typed but does not pass the checksum shape is NOT
  // a B2B sale as far as this page is concerned — it falls into B2CS, where
  // the tax is still right but the customer loses the credit. Worth saying.
  const badGstins = useMemo(
    () => periodInvoices.filter((i) => hasGstin(i?.buyerGstin) && !isValidGstin(i.buyerGstin)).map((i) => i.id),
    [periodInvoices]
  );

  const storeGstin = String(storeInfo?.gstNo || "").trim();
  const empty = periodInvoices.length === 0;
  const fileName = (what) => `${what}-${period.slug}.csv`;

  const exp = (what, headers, rows, label) => {
    if (!rows.length) { showToast(`Nothing to export in ${period.label}`, "warning"); return; }
    exportCSV(fileName(what), headers, rows);
    showToast(`${label} exported`, "success");
  };

  const exportAll = () => {
    if (empty) { showToast(`No sales in ${period.label}`, "warning"); return; }
    exp("gstr1-b2b", B2B_HEADERS, b2bCsvRows(r1.b2b), "B2B");
    exp("gstr1-b2cs", B2CS_HEADERS, b2csCsvRows(r1.b2cs), "B2CS");
    exp("gstr1-hsn", HSN_HEADERS, hsnCsvRows(r1.hsn), "HSN");
    exp("gstr1-docs", DOCS_HEADERS, docsCsvRows(r1.docs), "Document summary");
    exp("gstr3b", GSTR3B_HEADERS, gstr3bCsvRows(r3b), "GSTR-3B");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title text-2xl font-bold">GST Returns</h1>
          <p className="text-xs t-muted mt-1">
            GSTR-1 and GSTR-3B for <strong className="t-secondary">{period.label}</strong>
            {storeGstin ? <> · GSTIN {storeGstin}</> : null}
            {" · "}{stateCodeToName[stateCode] || "Tamil Nadu"} ({stateCode})
          </p>
        </div>
        <Btn onClick={exportAll}>⬇ Export all tables</Btn>
      </div>

      <div className="card p-4">
        <GstPeriodFilter period={period} idPrefix="gst-returns" showSupply={false} />
      </div>

      {/* ── Before you file ─────────────────────────────────────────────── */}
      <Card title="Before you file">
        <ul className="divide-y divide-emerald-800/20">
          <Check
            ok={Boolean(storeGstin)}
            label={storeGstin ? "Your GSTIN is on file" : "No GSTIN in Store Settings"}
            detail={storeGstin ? undefined : "The return is filed under your GSTIN. Add it in Store Settings → Store Details."}
          />
          <Check
            ok={r1.interState.length === 0}
            label={r1.interState.length === 0
              ? "Every sale is intra-state"
              : `${r1.interState.length} sale${r1.interState.length === 1 ? "" : "s"} to a buyer registered in another state`}
            detail={r1.interState.length === 0
              ? undefined
              : `IGST was due on ${r1.interState.map((f) => f.id).join(", ")}, but CGST+SGST was charged. This app does not raise IGST invoices — the bill has to be corrected before these figures are filed.`}
          />
          <Check
            ok={badGstins.length === 0}
            label={badGstins.length === 0 ? "Buyer GSTINs are well formed" : `${badGstins.length} invoice${badGstins.length === 1 ? " has" : "s have"} a GSTIN that does not look valid`}
            detail={badGstins.length === 0 ? undefined : `${badGstins.join(", ")} — these are reported as B2C, so the buyer cannot claim the credit.`}
          />
          <Check
            ok={r1.missingHsnLines === 0}
            label={r1.missingHsnLines === 0 ? "Every item sold has an HSN code" : `${r1.missingHsnLines} HSN row${r1.missingHsnLines === 1 ? "" : "s"} with no code`}
            detail={r1.missingHsnLines === 0 ? undefined : "Table 12 needs an HSN code per line. Add them on the Items page."}
          />
          <Check
            ok={r1.nil.taxable === 0}
            label={r1.nil.taxable === 0 ? "No nil-rated sales to classify" : `${fmtCurrency(r1.nil.taxable)} sold at 0%`}
            detail={r1.nil.taxable === 0 ? undefined : "The return splits this into nil-rated, exempt and non-GST. The app records only the rate, so classify it yourself before filing."}
          />
        </ul>
        <p className="text-xs t-muted mt-3 pt-3 border-t border-emerald-800/20">
          GST is due on the <strong>invoice</strong>, not on the payment. Unpaid sales are included here, which is correct and is the usual reason these figures differ from a cash summary.
        </p>
      </Card>

      {empty ? (
        <div className="card p-6 text-sm t-muted">
          {period.incomplete ? "Choose a start and end date." : `No invoices in ${period.label}. Nothing to file from this app for that period — a nil return is still due on the portal.`}
        </div>
      ) : (
        <>
          {/* ── GSTR-3B ─────────────────────────────────────────────────── */}
          <Card title="GSTR-3B — summary return"
            right={<Btn size="sm" variant="outline" onClick={() => exp("gstr3b", GSTR3B_HEADERS, gstr3bCsvRows(r3b), "GSTR-3B")}>⬇ CSV</Btn>}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-emerald-300 uppercase border-b border-emerald-700/30">
                  <tr>
                    <th className="text-left py-2 pr-3">Box</th>
                    <th className="text-left py-2 pr-3">Description</th>
                    <th className="text-right py-2 pr-3">Taxable value</th>
                    <th className="text-right py-2 pr-3">CGST</th>
                    <th className="text-right py-2">SGST</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-800/20">
                  <tr>
                    <td className="py-2 pr-3 font-mono text-xs text-emerald-400">3.1(a)</td>
                    <td className="py-2 pr-3 text-emerald-200">Outward taxable supplies</td>
                    <td className="py-2 pr-3 text-right"><Money v={r3b.outward.taxable} /></td>
                    <td className="py-2 pr-3 text-right"><Money v={r3b.outward.cgst} /></td>
                    <td className="py-2 text-right"><Money v={r3b.outward.sgst} /></td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-mono text-xs text-emerald-400">3.1(c)</td>
                    <td className="py-2 pr-3 text-emerald-200">Nil rated / exempted</td>
                    <td className="py-2 pr-3 text-right"><Money v={r3b.nilRated.taxable} /></td>
                    <td className="py-2 pr-3 text-right t-muted">—</td>
                    <td className="py-2 text-right t-muted">—</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-mono text-xs text-emerald-400">4(A)(5)</td>
                    <td className="py-2 pr-3 text-emerald-200">
                      ITC available — all other ITC
                      <span className="block text-xs t-muted">From {r3b.counts.purchases} purchase bill{r3b.counts.purchases === 1 ? "" : "s"} recorded in this period</span>
                    </td>
                    <td className="py-2 pr-3 text-right"><Money v={r3b.itc.taxable} /></td>
                    <td className="py-2 pr-3 text-right"><Money v={r3b.itc.cgst} /></td>
                    <td className="py-2 text-right"><Money v={r3b.itc.sgst} /></td>
                  </tr>
                  <tr className="border-t-2 border-emerald-700/40">
                    <td className="py-2.5 pr-3 font-mono text-xs text-emerald-400">6.1</td>
                    <td className="py-2.5 pr-3 font-bold text-emerald-100">Tax payable in cash</td>
                    <td className="py-2.5 pr-3 text-right t-muted">—</td>
                    <td className="py-2.5 pr-3 text-right"><Money v={r3b.payable.cgst} bold /></td>
                    <td className="py-2.5 text-right"><Money v={r3b.payable.sgst} bold /></td>
                  </tr>
                  {(r3b.carried.cgst > 0 || r3b.carried.sgst > 0) && (
                    <tr>
                      <td className="py-2 pr-3"></td>
                      <td className="py-2 pr-3 text-emerald-200">Credit carried forward</td>
                      <td className="py-2 pr-3 text-right t-muted">—</td>
                      <td className="py-2 pr-3 text-right"><Money v={r3b.carried.cgst} /></td>
                      <td className="py-2 text-right"><Money v={r3b.carried.sgst} /></td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border border-emerald-700/30"
              style={{ background: "linear-gradient(135deg,rgba(16,185,129,.10),rgba(99,102,241,.06))" }}>
              <span className="text-sm font-semibold text-emerald-200">Total payable in cash</span>
              <span className="text-xl font-bold page-title tabular-nums">{fmtCurrency(r3b.totalPayable)}</span>
            </div>
            <p className="text-xs t-muted mt-3">
              CGST and SGST are separate heads: credit under one cannot be set against liability under the other, so each is netted on its own. The ITC figure is what your own purchase bills carry — the amount you may actually claim is what appears in GSTR-2B on the portal, and the two have to be reconciled before you file.
            </p>
          </Card>

          {/* ── GSTR-1 ──────────────────────────────────────────────────── */}
          <Card title={`GSTR-1 · Table 4A — B2B (${r1.b2bTotals.invoices} invoice${r1.b2bTotals.invoices === 1 ? "" : "s"})`}
            right={<Btn size="sm" variant="outline" onClick={() => exp("gstr1-b2b", B2B_HEADERS, b2bCsvRows(r1.b2b), "B2B")}>⬇ CSV</Btn>}>
            {r1.b2b.length === 0 ? (
              <p className="text-sm t-muted">No sales to a registered buyer in this period.</p>
            ) : (
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="thead-sticky text-xs text-emerald-300 uppercase">
                    <tr>
                      {["GSTIN", "Invoice", "Date", "Buyer", "Rate", "Taxable", "CGST", "SGST"].map((h, i) => (
                        <th key={h} className={`py-2 pr-3 ${i >= 4 ? "text-right" : "text-left"}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-800/20">
                    {r1.b2b.map((r, i) => (
                      <tr key={`${r.id}-${r.rate}-${i}`}>
                        <td className="py-2 pr-3 font-mono text-xs text-emerald-300">{r.gstin}</td>
                        <td className="py-2 pr-3 text-emerald-200">{r.id}</td>
                        <td className="py-2 pr-3 t-muted text-xs">{r.date}</td>
                        <td className="py-2 pr-3 text-emerald-200">{r.customer || "—"}</td>
                        <td className="py-2 pr-3 text-right text-emerald-300">{r.rate}%</td>
                        <td className="py-2 pr-3 text-right"><Money v={r.taxable} /></td>
                        <td className="py-2 pr-3 text-right"><Money v={r.cgst} /></td>
                        <td className="py-2 text-right"><Money v={r.sgst} /></td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-emerald-700/40 font-bold">
                      <td className="py-2 pr-3 text-emerald-100" colSpan={5}>Total</td>
                      <td className="py-2 pr-3 text-right"><Money v={r1.b2bTotals.taxable} bold /></td>
                      <td className="py-2 pr-3 text-right"><Money v={r1.b2bTotals.cgst} bold /></td>
                      <td className="py-2 text-right"><Money v={r1.b2bTotals.sgst} bold /></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </Card>

          <Card title="GSTR-1 · Table 7 — B2C (summary)"
            right={<Btn size="sm" variant="outline" onClick={() => exp("gstr1-b2cs", B2CS_HEADERS, b2csCsvRows(r1.b2cs), "B2CS")}>⬇ CSV</Btn>}>
            {r1.b2cs.length === 0 ? (
              <p className="text-sm t-muted">No counter sales in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-xs text-emerald-300 uppercase border-b border-emerald-700/30">
                    <tr>
                      <th className="text-left py-2 pr-3">Place of supply</th>
                      <th className="text-left py-2 pr-3">Rate</th>
                      <th className="text-right py-2 pr-3">Invoices</th>
                      <th className="text-right py-2 pr-3">Taxable</th>
                      <th className="text-right py-2 pr-3">CGST</th>
                      <th className="text-right py-2">SGST</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-800/20">
                    {r1.b2cs.map((r) => (
                      <tr key={r.rate}>
                        <td className="py-2 pr-3 text-emerald-200">{r.pos} — {stateCodeToName[r.pos] || ""}</td>
                        <td className="py-2 pr-3 text-emerald-300">{r.rate}%</td>
                        <td className="py-2 pr-3 text-right tabular-nums t-muted">{r.invoices}</td>
                        <td className="py-2 pr-3 text-right"><Money v={r.taxable} /></td>
                        <td className="py-2 pr-3 text-right"><Money v={r.cgst} /></td>
                        <td className="py-2 text-right"><Money v={r.sgst} /></td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-emerald-700/40 font-bold">
                      <td className="py-2 pr-3 text-emerald-100" colSpan={3}>Total</td>
                      <td className="py-2 pr-3 text-right"><Money v={r1.b2csTotals.taxable} bold /></td>
                      <td className="py-2 pr-3 text-right"><Money v={r1.b2csTotals.cgst} bold /></td>
                      <td className="py-2 text-right"><Money v={r1.b2csTotals.sgst} bold /></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </Card>

          <Card title="GSTR-1 · Table 12 — HSN summary"
            right={<Btn size="sm" variant="outline" onClick={() => exp("gstr1-hsn", HSN_HEADERS, hsnCsvRows(r1.hsn), "HSN")}>⬇ CSV</Btn>}>
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="thead-sticky text-xs text-emerald-300 uppercase">
                  <tr>
                    <th className="text-left py-2 pr-3">HSN</th>
                    <th className="text-left py-2 pr-3">Description</th>
                    <th className="text-left py-2 pr-3">UQC</th>
                    <th className="text-right py-2 pr-3">Qty</th>
                    <th className="text-right py-2 pr-3">Rate</th>
                    <th className="text-right py-2 pr-3">Taxable</th>
                    <th className="text-right py-2 pr-3">CGST</th>
                    <th className="text-right py-2">SGST</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-800/20">
                  {r1.hsn.map((h, i) => (
                    <tr key={`${h.hsn}-${h.rate}-${h.uqc}-${i}`}>
                      <td className="py-2 pr-3 font-mono text-xs">
                        {h.hsn ? <span className="text-emerald-300">{h.hsn}</span> : <Badge color="orange">missing</Badge>}
                      </td>
                      <td className="py-2 pr-3 text-emerald-200">{h.description}</td>
                      <td className="py-2 pr-3 text-xs t-muted">{h.uqc}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-emerald-200">{h.qty}</td>
                      <td className="py-2 pr-3 text-right text-emerald-300">{h.rate}%</td>
                      <td className="py-2 pr-3 text-right"><Money v={h.taxable} /></td>
                      <td className="py-2 pr-3 text-right"><Money v={h.cgst} /></td>
                      <td className="py-2 text-right"><Money v={h.sgst} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="GSTR-1 · Table 13 — documents issued"
            right={<Btn size="sm" variant="outline" onClick={() => exp("gstr1-docs", DOCS_HEADERS, docsCsvRows(r1.docs), "Document summary")}>⬇ CSV</Btn>}>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                ["From", r1.docs.from],
                ["To", r1.docs.to],
                ["Total issued", r1.docs.total],
                ["Cancelled", r1.docs.cancelled],
              ].map(([label, value]) => (
                <div key={label} className="px-3 py-2.5 rounded-xl border border-emerald-700/30 bg-emerald-900/20">
                  <div className="text-[11px] uppercase tracking-wide t-muted">{label}</div>
                  <div className="text-sm font-bold text-emerald-200 mt-0.5 tabular-nums">{value || "—"}</div>
                </div>
              ))}
            </div>
            <p className="text-xs t-muted mt-3">
              The app has no invoice cancellation, so this always reports zero cancelled. If you voided a bill outside the app, add it on the portal.
            </p>
          </Card>
        </>
      )}

      <div className="card p-4">
        <div className="text-sm font-bold text-emerald-100 mb-2">How to file these</div>
        <ol className="text-sm t-muted space-y-1.5 list-decimal list-inside">
          <li>Export the tables above.</li>
          <li>Open the government's free <strong className="t-secondary">GSTR-1 Offline Tool</strong>, import the CSVs section by section, and generate the JSON.</li>
          <li>Upload that JSON on the GST portal, check the summary it computes against the totals here, and submit.</li>
          <li>For GSTR-3B, key the five boxes above into the portal's form — 3B has no upload for a shop this size.</li>
        </ol>
        <p className="text-xs t-muted mt-3">
          The CSV column headings follow the Offline Tool's layout, which changes between releases — check them against the version you have before importing. This app cannot submit to the portal itself: that needs a GSTN connection through a licensed GSP.
        </p>
      </div>
    </div>
  );
}
