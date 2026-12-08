// ── GSTR-1 and GSTR-3B ────────────────────────────────────────────────────────
// Turns the invoices and purchases already in the app into the tables a GST
// return asks for.
//
// WHAT THIS IS, AND IS NOT
//
// It PREPARES the return. It does not FILE it. Filing happens on the GST
// portal, either by uploading the JSON the government's free Offline Tool
// builds from these tables, or by keying the 3B summary into the portal's own
// form. Filing straight from the app would mean an API call to GSTN, which is
// only open through a licensed GSP under a commercial contract — it is not a
// thing a desktop application can do on its own, and pretending otherwise
// would be a promise the app cannot keep.
//
// GST IS CHARGED ON THE INVOICE, NOT ON THE PAYMENT.
// Everything here is derived from invoices raised in the period, regardless
// of whether the customer has paid. An unpaid sale is still an outward
// supply, and the tax on it is still due. This is the single most common way
// a shop's own figures disagree with its return, so it is stated rather than
// assumed.
//
// SCOPE THIS APP IMPOSES
//
//  • No IGST. Every line carries CGST and SGST, so every supply here is
//    treated as INTRA-STATE, in the store's own state. `interStateFlags()`
//    finds the sales where that assumption is visibly wrong — a buyer whose
//    GSTIN belongs to another state — because filing those as CGST/SGST is a
//    real error, not a formatting one.
//  • A 0% line cannot be told apart from a nil-rated, exempt or non-GST one;
//    the data simply is not there. They are reported as one figure, and the
//    caller is told to split it before filing.
//  • Cess, reverse charge, e-commerce supplies, advances and credit notes are
//    not modelled anywhere in the app, so they are reported as zero rather
//    than guessed at.

import {
  num, round2, lineBaseR, lineCgst, lineSgst,
  isValidGstin, normalizeGstin, documentFigures,
} from "./helpers";
import { datePart } from "../hooks/useGstPeriod";

/** The combined slab, which is how a return names a rate: 9+9 is "18%". */
export const slabOf = (line) => round2(num(line?.cgst) + num(line?.sgst));

/** "2026-11-29" → "29-11-2026", the portal's date format. */
export const gstDate = (d) => {
  const s = datePart(d);
  if (!s) return "";
  const [y, m, day] = s.split("-");
  return `${day}-${m}-${y}`;
};

// Unit Quantity Codes. The app's unit names are free text chosen for a shop
// counter; the return wants the government's code. Anything unrecognised
// falls through to OTH, which is a valid code — better than inventing one.
const UQC = {
  piece: "PCS-PIECES", pieces: "PCS-PIECES", pcs: "PCS-PIECES", nos: "NOS-NUMBERS",
  number: "NOS-NUMBERS", kg: "KGS-KILOGRAMS", kgs: "KGS-KILOGRAMS",
  kilogram: "KGS-KILOGRAMS", gram: "GMS-GRAMMES", g: "GMS-GRAMMES",
  gms: "GMS-GRAMMES", litre: "LTR-LITRES", liter: "LTR-LITRES", l: "LTR-LITRES",
  ltr: "LTR-LITRES", ml: "MLT-MILILITRE", bag: "BAG-BAGS", bags: "BAG-BAGS",
  box: "BOX-BOX", bottle: "BTL-BOTTLES", packet: "PAC-PACKS", pack: "PAC-PACKS",
  quintal: "QTL-QUINTAL", ton: "TON-TONNES", tonne: "TON-TONNES",
  bundle: "BDL-BUNDLES", dozen: "DOZ-DOZENS", meter: "MTR-METERS", metre: "MTR-METERS",
};
export const uqcOf = (unit) => UQC[String(unit || "").trim().toLowerCase()] || "OTH-OTHERS";

/** The state a GSTIN belongs to — its first two digits. */
const stateOf = (gstin) => normalizeGstin(gstin).slice(0, 2);

/**
 * Sales where CGST/SGST was charged to a buyer registered in another state.
 * Those are inter-state supplies on which IGST was due, so both the invoice
 * and the return are wrong. Reported, never silently corrected: the fix is to
 * reissue the invoice, which is the shopkeeper's decision and their auditor's.
 */
export function interStateFlags(invoices = [], homeState = "33") {
  return (invoices || [])
    .filter((inv) => isValidGstin(inv?.buyerGstin) && stateOf(inv.buyerGstin) !== String(homeState))
    .map((inv) => ({
      id: inv.id,
      date: datePart(inv.date),
      gstin: normalizeGstin(inv.buyerGstin),
      buyerState: stateOf(inv.buyerGstin),
    }));
}

// ── GSTR-1 ───────────────────────────────────────────────────────────────────

/**
 * @param {object[]} invoices  already filtered to the return period
 * @param {object[]} customers for the buyer's name
 * @param {object}   opts      { stateCode, items } — items supply the HSN code
 */
export function gstr1(invoices = [], customers = [], opts = {}) {
  const homeState = String(opts.stateCode || "33");
  const byItem = new Map((opts.items || []).map((i) => [String(i.id), i]));
  const byCust = new Map((customers || []).map((c) => [String(c.id), c]));

  const b2b = [];
  const b2csMap = new Map();          // rate → row
  const hsnMap = new Map();           // hsn|rate|uqc → row
  let nilTaxable = 0;

  for (const inv of invoices || []) {
    const registered = isValidGstin(inv?.buyerGstin);
    const figures = documentFigures(inv);

    // Per-invoice rate slabs, because B2B reports one row per invoice per rate.
    const slabs = new Map();
    for (const l of inv?.items || []) {
      const rate = slabOf(l);
      const base = lineBaseR(l);
      const c = lineCgst(l);
      const s = lineSgst(l);

      const row = slabs.get(rate) || { rate, taxable: 0, cgst: 0, sgst: 0 };
      row.taxable += base; row.cgst += c; row.sgst += s;
      slabs.set(rate, row);

      if (rate === 0) nilTaxable += base;

      // Table 12 counts every line, B2B and B2C alike.
      const item = byItem.get(String(l.itemId));
      const hsn = String(item?.hsnCode || "").trim();
      const uqc = uqcOf(item?.unit);
      const key = `${hsn}|${rate}|${uqc}`;
      const h = hsnMap.get(key) || {
        hsn, uqc, rate, description: item?.name || l.name || "",
        qty: 0, taxable: 0, cgst: 0, sgst: 0, missingHsn: !hsn,
      };
      h.qty += num(l.qty); h.taxable += base; h.cgst += c; h.sgst += s;
      hsnMap.set(key, h);
    }

    for (const row of slabs.values()) {
      if (registered) {
        b2b.push({
          gstin: normalizeGstin(inv.buyerGstin),
          id: inv.id,
          date: datePart(inv.date),
          invoiceValue: round2(figures.payable),
          pos: homeState,
          reverseCharge: "N",
          invoiceType: "Regular B2B",
          rate: row.rate,
          taxable: round2(row.taxable),
          cgst: round2(row.cgst),
          sgst: round2(row.sgst),
          customer: byCust.get(String(inv.customerId))?.name || inv.customerName || "",
        });
      } else {
        // Table 7 is a SUMMARY: one line per rate per place of supply, with no
        // invoice numbers. Intra-state only, so the place of supply is always
        // the store's own state and "OE" (other than e-commerce) is the type.
        const r = b2csMap.get(row.rate) || { type: "OE", pos: homeState, rate: row.rate, taxable: 0, cgst: 0, sgst: 0, invoices: 0 };
        r.taxable += row.taxable; r.cgst += row.cgst; r.sgst += row.sgst;
        // One per INVOICE, not per line: `slabs` is already keyed by rate, so
        // a bill with three 18% lines counts once against the 18% row.
        r.invoices += 1;
        b2csMap.set(row.rate, r);
      }
    }
  }

  const round = (r) => ({ ...r, taxable: round2(r.taxable), cgst: round2(r.cgst), sgst: round2(r.sgst) });
  const b2cs = [...b2csMap.values()].map(round).sort((a, b) => a.rate - b.rate);
  const hsn = [...hsnMap.values()]
    .map((h) => ({ ...round(h), qty: round2(h.qty), value: round2(h.taxable + h.cgst + h.sgst) }))
    .sort((a, b) => (a.hsn || "￿").localeCompare(b.hsn || "￿") || a.rate - b.rate);

  const sum = (rows, k) => round2(rows.reduce((t, r) => t + num(r[k]), 0));
  const b2bTotals = { taxable: sum(b2b, "taxable"), cgst: sum(b2b, "cgst"), sgst: sum(b2b, "sgst"),
                      invoices: new Set(b2b.map((r) => r.id)).size };
  const b2csTotals = { taxable: sum(b2cs, "taxable"), cgst: sum(b2cs, "cgst"), sgst: sum(b2cs, "sgst") };

  return {
    b2b, b2cs, hsn,
    b2bTotals, b2csTotals,
    nil: { taxable: round2(nilTaxable) },
    docs: documentSummary(invoices),
    missingHsnLines: hsn.filter((h) => h.missingHsn).length,
    interState: interStateFlags(invoices, homeState),
    totals: {
      taxable: round2(b2bTotals.taxable + b2csTotals.taxable),
      cgst: round2(b2bTotals.cgst + b2csTotals.cgst),
      sgst: round2(b2bTotals.sgst + b2csTotals.sgst),
      invoices: (invoices || []).length,
    },
  };
}

/**
 * Table 13 — the serial numbers issued in the period.
 *
 * Sorted by the NUMERIC tail of the id, not as text: "INV-9" sorts after
 * "INV-10" as a string, which would report a range that excludes most of the
 * month's bills.
 */
export function documentSummary(invoices = []) {
  const tail = (id) => {
    const m = String(id || "").match(/(\d+)\s*$/);
    return m ? Number(m[1]) : null;
  };
  const sorted = (invoices || [])
    .map((i) => ({ id: i?.id, n: tail(i?.id) }))
    .filter((x) => x.id)
    .sort((a, b) => (a.n ?? Infinity) - (b.n ?? Infinity) || String(a.id).localeCompare(String(b.id)));

  return {
    nature: "Invoices for outward supply",
    from: sorted[0]?.id || "",
    to: sorted[sorted.length - 1]?.id || "",
    total: sorted.length,
    cancelled: 0,   // the app has no cancellation; deletions leave no record
  };
}

// ── GSTR-3B ──────────────────────────────────────────────────────────────────

/**
 * The summary return: what was sold, what tax was collected, what credit the
 * purchases carry, and what is left to pay.
 *
 * CGST and SGST are SEPARATE HEADS. Credit under one cannot be set against
 * liability under the other, so the payable is computed per head and a
 * surplus on one side does not cancel a shortfall on the other. Netting them
 * together would understate the cash actually due.
 *
 * @param {object[]} invoices  outward supplies in the period
 * @param {object[]} purchases inward supplies in the period
 */
export function gstr3b(invoices = [], purchases = [], opts = {}) {
  let taxable = 0, cgst = 0, sgst = 0, nil = 0;
  for (const inv of invoices || []) {
    for (const l of inv?.items || []) {
      const base = lineBaseR(l);
      if (slabOf(l) === 0) { nil += base; continue; }
      taxable += base; cgst += lineCgst(l); sgst += lineSgst(l);
    }
  }

  let itcCgst = 0, itcSgst = 0, inwardTaxable = 0;
  for (const pur of purchases || []) {
    for (const l of pur?.items || []) {
      inwardTaxable += lineBaseR(l);
      itcCgst += lineCgst(l);
      itcSgst += lineSgst(l);
    }
  }

  const out = { cgst: round2(cgst), sgst: round2(sgst) };
  const itc = { cgst: round2(itcCgst), sgst: round2(itcSgst) };
  const payable = {
    cgst: round2(Math.max(0, out.cgst - itc.cgst)),
    sgst: round2(Math.max(0, out.sgst - itc.sgst)),
  };
  const carried = {
    cgst: round2(Math.max(0, itc.cgst - out.cgst)),
    sgst: round2(Math.max(0, itc.sgst - out.sgst)),
  };

  return {
    // 3.1(a) Outward taxable supplies (other than zero rated, nil and exempt)
    outward: { taxable: round2(taxable), ...out, igst: 0, cess: 0 },
    // 3.1(c) Other outward supplies (nil rated, exempted)
    nilRated: { taxable: round2(nil) },
    // 4(A)(5) All other ITC
    itc: { ...itc, igst: 0, cess: 0, taxable: round2(inwardTaxable) },
    payable,
    carried,
    totalPayable: round2(payable.cgst + payable.sgst),
    counts: { invoices: (invoices || []).length, purchases: (purchases || []).length },
  };
}

// ── Export shapes ────────────────────────────────────────────────────────────
// Column orders follow the government's GSTR-1 Offline Tool CSV layout. That
// tool changes between releases, so the UI says to check the headings against
// the version in use rather than claiming a permanent match.

export const B2B_HEADERS = ["GSTIN/UIN of Recipient", "Receiver Name", "Invoice Number",
  "Invoice date", "Invoice Value", "Place Of Supply", "Reverse Charge",
  "Applicable % of Tax Rate", "Invoice Type", "E-Commerce GSTIN", "Rate",
  "Taxable Value", "Cess Amount"];

export const b2bCsvRows = (rows = []) => rows.map((r) => [
  r.gstin, r.customer, r.id, gstDate(r.date), r.invoiceValue.toFixed(2),
  r.pos, r.reverseCharge, "", r.invoiceType, "", r.rate, r.taxable.toFixed(2), "0.00",
]);

export const B2CS_HEADERS = ["Type", "Place Of Supply", "Applicable % of Tax Rate",
  "Rate", "Taxable Value", "Cess Amount", "E-Commerce GSTIN"];

export const b2csCsvRows = (rows = []) => rows.map((r) => [
  r.type, r.pos, "", r.rate, r.taxable.toFixed(2), "0.00", "",
]);

export const HSN_HEADERS = ["HSN", "Description", "UQC", "Total Quantity",
  "Total Value", "Rate", "Taxable Value", "Integrated Tax Amount",
  "Central Tax Amount", "State/UT Tax Amount", "Cess Amount"];

export const hsnCsvRows = (rows = []) => rows.map((r) => [
  r.hsn, r.description, r.uqc, r.qty, r.value.toFixed(2), r.rate,
  r.taxable.toFixed(2), "0.00", r.cgst.toFixed(2), r.sgst.toFixed(2), "0.00",
]);

export const DOCS_HEADERS = ["Nature of Document", "Sr. No. From", "Sr. No. To",
  "Total Number", "Cancelled"];

export const docsCsvRows = (d) => [[d.nature, d.from, d.to, d.total, d.cancelled]];

export const GSTR3B_HEADERS = ["Box", "Description", "Taxable Value", "CGST", "SGST", "IGST", "Cess"];

export const gstr3bCsvRows = (s) => [
  ["3.1(a)", "Outward taxable supplies (other than zero rated, nil and exempt)",
    s.outward.taxable.toFixed(2), s.outward.cgst.toFixed(2), s.outward.sgst.toFixed(2), "0.00", "0.00"],
  ["3.1(c)", "Other outward supplies (nil rated, exempted)",
    s.nilRated.taxable.toFixed(2), "0.00", "0.00", "0.00", "0.00"],
  ["4(A)(5)", "ITC available — all other ITC",
    s.itc.taxable.toFixed(2), s.itc.cgst.toFixed(2), s.itc.sgst.toFixed(2), "0.00", "0.00"],
  ["6.1", "Tax payable in cash (output tax less ITC, per head)",
    "", s.payable.cgst.toFixed(2), s.payable.sgst.toFixed(2), "0.00", "0.00"],
  ["", "Credit carried forward", "", s.carried.cgst.toFixed(2), s.carried.sgst.toFixed(2), "0.00", "0.00"],
];
