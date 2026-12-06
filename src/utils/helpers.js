// ── Utility Functions ─────────────────────────────────────────────────────────

// Coerce any value to a finite number; undefined/null/NaN/Infinity → 0.
// Every money calculation funnels through this so a missing field can never
// produce NaN in a total or on a printed invoice.
export const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

// Round to 2 decimals (paise), FP-safe.
export const round2 = (n) => Math.round(num(n) * 100) / 100;

// Currency formatting. Guards against NaN/undefined so totals never render "₹NaN".
export const fmtCurrency = (n) => `₹${num(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ── Line-item math (single source of truth for invoices & purchases) ──────────
// base = qty × price × (1 − discount%);  tax = base × (cgst% + sgst%)
export const lineBase = (l) => num(l.qty) * num(l.price) * (1 - num(l.discount) / 100);
export const lineTax = (l) => lineBase(l) * ((num(l.cgst) + num(l.sgst)) / 100);
export const lineTotal = (l) => lineBase(l) + lineTax(l);
// Cost of goods for a line = qty × unit cost captured at sale time.
export const lineCost = (l) => num(l.qty) * num(l.cost);

// ── Rounded line figures — what a document must DISPLAY, print and store ─────
// A tax invoice has to foot: the CGST column must add up to the CGST total and
// the line totals to the grand total. That only holds if rounding happens once
// per line and every total is summed from the already-rounded figures. The raw
// lineBase/lineTax above stay exact for internal maths; these are the printable
// ones.
export const lineBaseR = (l) => round2(lineBase(l));
// Taken off the ROUNDED base so CGST = Taxable × rate can be verified straight
// off the printed row.
export const lineCgst = (l) => round2(lineBaseR(l) * (num(l.cgst) / 100));
export const lineSgst = (l) => round2(lineBaseR(l) * (num(l.sgst) / 100));
export const lineTotalR = (l) => round2(lineBaseR(l) + lineCgst(l) + lineSgst(l));

// Totals for a whole invoice or purchase, summed from the rounded line figures.
// Guarantees subtotal + totalTax === total AND that each printed column adds up
// to its own total.
export const documentTotals = (items = []) => {
  const list = Array.isArray(items) ? items : [];
  const subtotal = round2(list.reduce((s, l) => s + lineBaseR(l), 0));
  const cgst = round2(list.reduce((s, l) => s + lineCgst(l), 0));
  const sgst = round2(list.reduce((s, l) => s + lineSgst(l), 0));
  const totalTax = round2(cgst + sgst);
  const total = round2(subtotal + totalTax);
  // Round-off: the PAYABLE amount goes to the nearest rupee, the way Indian
  // tax invoices settle. Nearest, never down — a total ending .01-.49 rounds
  // down and .50-.99 rounds up, so it nets to roughly zero over many bills
  // rather than quietly costing the shop half a rupee each time.
  //
  // `total` is deliberately left alone: CGST and SGST are what gets filed in
  // GSTR-1 and must never be altered, so the adjustment comes out of the
  // payable line only. That is why subtotal + totalTax can differ from
  // `payable` by up to ₹0.49 — that difference IS the Round Off line.
  const payable = Math.round(total);
  const roundOff = round2(payable - total);
  return { subtotal, cgst, sgst, totalTax, total, payable, roundOff };
};

/**
 * Figures to display for a SAVED document.
 *
 * Records written before round-off existed have no `roundOff` field; their
 * stored total is authoritative and must not be silently restated, so they
 * render exactly as they were settled. Newer records carry what was stored.
 */
export const documentFigures = (doc) => {
  const computed = documentTotals(doc?.items);
  const storedTotal = num(doc?.total);

  if (doc?.roundOff === undefined || doc?.roundOff === null) {
    // ── Legacy document: saved before roundOff was recorded ──────────────────
    // `payable` is the figure the customer was actually billed, so it comes
    // from the stored total. The line figures are recomputed. Those two can
    // differ by paise, because the stored total was rounded to the rupee when
    // the bill was raised.
    //
    // This used to report roundOff: 0 regardless, which made the document
    // contradict itself — INV-002 printed lines summing to ₹999.99 under a
    // stated payable of ₹1,000.00, with a round-off line reading zero. A tax
    // invoice has to add up; the round-off row exists precisely to carry this
    // difference, so derive it instead of claiming there isn't one.
    const payable = storedTotal || computed.total;
    const lineSum = round2(num(computed.subtotal) + num(computed.totalTax));
    const gap = round2(payable - lineSum);

    // Only a sub-rupee gap is rounding. Anything larger is a real discrepancy
    // — an edited total, a line removed after the fact — and labelling it
    // "round off" would disguise it. Those stay visible rather than absorbed.
    const roundOff = Math.abs(gap) < 1 ? gap : 0;
    return { ...computed, payable, roundOff, legacy: true };
  }

  return { ...computed, payable: storedTotal, roundOff: num(doc.roundOff), legacy: false };
};

// ── Tax-inclusive entry (MRP → base + CGST + SGST) ────────────────────────────
// Suppliers and price tags quote ONE all-in figure. These back out the GST
// already baked into it so nobody has to reach for a calculator. This is the
// exact inverse of lineTax():
//   base = inclusive / (1 + (cgst% + sgst%)/100);   tax = inclusive − base
export const gstRate = (cgstPct, sgstPct) => (num(cgstPct) + num(sgstPct)) / 100;

export const exclusiveFromInclusive = (inclusive, cgstPct, sgstPct) =>
  num(inclusive) / (1 + gstRate(cgstPct, sgstPct));

export const inclusiveFromExclusive = (exclusive, cgstPct, sgstPct) =>
  num(exclusive) * (1 + gstRate(cgstPct, sgstPct));

// Full breakdown of an all-in amount. Every figure is rounded to paise and
// reconciled so that base + cgst + sgst === total EXACTLY — the rounding
// remainder is absorbed by `base`, never by a tax figure, because a printed
// CGST/SGST amount has to match rate × base as closely as paise allow.
// The tax is apportioned between CGST and SGST in the ratio of the rates
// themselves, so an even 9/9 stays even and an uneven 12/6 splits 2:1.
export const splitInclusive = (inclusive, cgstPct, sgstPct) => {
  const total = round2(inclusive);
  const c = num(cgstPct), s = num(sgstPct);
  const rate = gstRate(c, s);
  // No GST on this item (or a nonsensical negative rate): the whole amount is
  // base. Guarding here keeps the c/(c+s) apportionment below free of 0/0.
  if (rate <= 0) return { base: total, cgst: 0, sgst: 0, tax: 0, total };
  const tax = round2(total - round2(total / (1 + rate)));
  const cgst = round2(tax * (c / (c + s)));
  const sgst = round2(tax - cgst);
  return { base: round2(total - cgst - sgst), cgst, sgst, tax: round2(cgst + sgst), total };
};

// ── GSTIN ────────────────────────────────────────────────────────────────────
// A GSTIN is 15 characters: 2-digit state code, the supplier's 10-character
// PAN, a 1-digit entity number, the literal "Z", and a checksum character.
//
// Worth validating rather than accepting free text: a wrong GSTIN on a B2B
// invoice means the buyer cannot claim input tax credit against it, and the
// mistake only surfaces at filing time, weeks later.
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export const normalizeGstin = (v) => String(v || "").toUpperCase().replace(/\s+/g, "");

/**
 * Whether the number LOOKS right. Used to warn, never to block — a format
 * check must not stop a sale at the counter, and the pattern can lag changes
 * to how numbers are issued.
 */
export const isValidGstin = (v) => GSTIN_RE.test(normalizeGstin(v));

/** Whether a GSTIN was entered at all. This is what gets enforced. */
export const hasGstin = (v) => normalizeGstin(v).length > 0;

/** The 2-digit state code a GSTIN starts with, or "" if it isn't usable. */
export const gstinStateCode = (v) => {
  const g = normalizeGstin(v);
  return /^[0-9]{2}/.test(g) ? g.slice(0, 2) : "";
};

/**
 * B2B means the buyer is GST-registered. It matters beyond labelling: GSTR-1
 * reports B2B sales invoice by invoice, and B2C only in aggregate.
 *
 * Keyed on a GSTIN being PRESENT rather than well-formed: the shop decides
 * the sale is B2B by recording a number, and a typo should not silently
 * reclassify an invoice as retail.
 */
export const isB2B = (invoice) => hasGstin(invoice?.buyerGstin);

// ── GST-wise sales summary (GSTR-1 style) ────────────────────────────────────
// Groups every sold line by its GST rate slab, which is how GST returns are
// filed: one row per rate, carrying taxable value and the CGST/SGST split.
// Built from the same rounded line figures the invoices print, so the report
// reconciles with the documents instead of being a second opinion.
export const gstSummary = (invoices = []) => {
  const slabs = new Map();
  let taxable = 0, cgst = 0, sgst = 0;

  for (const inv of invoices || []) {
    for (const l of inv?.items || []) {
      // The slab is the COMBINED rate — a 9+9 line is an 18% slab, which is
      // how the rate is named on a return and how a shopkeeper thinks of it.
      const rate = round2(num(l.cgst) + num(l.sgst));
      const base = lineBaseR(l);
      const c = lineCgst(l);
      const sg = lineSgst(l);

      const row = slabs.get(rate) || { rate, taxable: 0, cgst: 0, sgst: 0, lines: 0 };
      row.taxable += base;
      row.cgst += c;
      row.sgst += sg;
      row.lines += 1;
      slabs.set(rate, row);

      taxable += base; cgst += c; sgst += sg;
    }
  }

  const rows = [...slabs.values()]
    .map((r) => ({
      ...r,
      taxable: round2(r.taxable),
      cgst: round2(r.cgst),
      sgst: round2(r.sgst),
      tax: round2(r.cgst + r.sgst),
      total: round2(r.taxable + r.cgst + r.sgst),
    }))
    .sort((a, b) => a.rate - b.rate);

  const totals = {
    taxable: round2(taxable),
    cgst: round2(cgst),
    sgst: round2(sgst),
    tax: round2(cgst + sgst),
    total: round2(taxable + cgst + sgst),
    invoices: (invoices || []).length,
  };
  return { rows, totals };
};

// ── B2B sales, invoice-wise ──────────────────────────────────────────────────
// GSTR-1 reports B2B supplies ONE ROW PER INVOICE — buyer GSTIN, invoice
// number, date, taxable value and the tax split — whereas B2C is reported
// only in aggregate. That is why this is a different shape from gstSummary()
// rather than another slice of it.
export const b2bSalesRows = (invoices = [], customers = []) => {
  const byId = new Map((customers || []).map((c) => [String(c?.id), c]));

  const rows = (invoices || [])
    .filter(isB2B)
    .map((inv) => {
      const f = documentFigures(inv);
      const cust = byId.get(String(inv?.customerId));
      // The rate slabs present on the invoice, e.g. "18%" or "5%, 18%".
      const slabs = [...new Set((inv?.items || []).map((l) => round2(num(l.cgst) + num(l.sgst))))]
        .sort((a, b) => a - b);
      return {
        id: inv?.id,
        date: inv?.date,
        customer: cust?.name || inv?.customerName || "—",
        gstin: normalizeGstin(inv?.buyerGstin),
        gstinLooksValid: isValidGstin(inv?.buyerGstin),
        slabs,
        taxable: f.subtotal,
        cgst: f.cgst,
        sgst: f.sgst,
        tax: f.totalTax,
        total: f.payable,
      };
    })
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));

  const sum = (k) => round2(rows.reduce((t, r) => t + r[k], 0));
  return {
    rows,
    totals: {
      invoices: rows.length,
      taxable: sum("taxable"),
      cgst: sum("cgst"),
      sgst: sum("sgst"),
      tax: sum("tax"),
      total: sum("total"),
      // Worth surfacing: a malformed GSTIN still files, but the buyer's input
      // tax credit will be rejected against it.
      suspect: rows.filter((r) => !r.gstinLooksValid).length,
    },
  };
};

// Cost of goods sold for a whole invoice. Prefers the cost frozen on each line
// at sale time; for legacy invoices without it, falls back to a per-line cost
// lookup (e.g. the item's current purchase price) when provided.
export const invoiceCOGS = (inv, costLookup) =>
  (inv?.items || []).reduce((s, l) => {
    const unit = l.cost != null ? num(l.cost) : (costLookup ? num(costLookup(l)) : 0);
    return s + num(l.qty) * unit;
  }, 0);

// Date helpers - uses LOCAL time, not UTC
export const today = () => {
  const d = new Date();
  return d.getFullYear() + "-" + 
    String(d.getMonth() + 1).padStart(2, "0") + "-" + 
    String(d.getDate()).padStart(2, "0");
};

export const nowTimestamp = () => {
  const d = new Date();
  return d.getFullYear() + "-" + 
    String(d.getMonth() + 1).padStart(2, "0") + "-" + 
    String(d.getDate()).padStart(2, "0") + " " + 
    String(d.getHours()).padStart(2, "0") + ":" + 
    String(d.getMinutes()).padStart(2, "0") + ":" + 
    String(d.getSeconds()).padStart(2, "0");
};

export const fmtDate = (dateStr) => {
  if (!dateStr) return "—";
  const datePart = String(dateStr).split(/[ T]/)[0];
  const [y, m, d] = datePart.split("-");
  return `${d}/${m}/${y}`;
};

export const fmtDateTime = (s) => {
  if (!s) return "—";
  if (!s.includes(" ")) return fmtDate(s);
  const [datePart, timePart] = s.split(" ");
  const [y, m, d] = datePart.split("-");
  const [hh, mm] = timePart.split(":");
  const h = parseInt(hh, 10);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${d}/${m}/${y} ${h12}:${mm} ${ampm}`;
};

// ID generators. Uses reduce instead of spread to avoid stack overflow at scale.
export const newId = (arr) => (arr.length ? arr.reduce((m, x) => (Number(x.id) > m ? Number(x.id) : m), 0) + 1 : 1);

export const generateUUID = () => {
  const timestamp = Date.now().toString(36);
  const randomPart = Math.random().toString(36).substring(2, 7);
  return `${timestamp}-${randomPart}`;
};

// Sequential Invoice ID (INV-001, INV-002, etc.). Uses reduce so it scales past
// ~100k items where Math.max(...spread) would blow the call stack.
/**
 * Next invoice number.
 *
 * B2B and retail run SEPARATE series — "B2B-INV-001" and "INV-001" — which
 * GST permits and which keeps each series unbroken.
 *
 * Anchored at the START only: that stops "B2B-INV-007" being counted as retail
 * number 7, while still recognising a suffixed legacy id like "INV-001-abc" so
 * a number already in use is never reissued.
 */
export const newInvId = (inv, { b2b = false } = {}) => {
  const re = b2b ? /^B2B-INV-(\d+)/ : /^INV-(\d+)/;
  const max = (inv || []).reduce((m, i) => {
    const match = String(i?.id || "").match(re);
    const n = match ? parseInt(match[1], 10) : 0;
    return n > m ? n : m;
  }, 0);
  return `${b2b ? "B2B-INV" : "INV"}-${String(max + 1).padStart(3, "0")}`;
};

// UUID-based Purchase ID
export const newPurId = (arr) => {
  const max = arr.reduce((m, i) => {
    const match = i.id && i.id.match(/PUR-(\d+)/);
    const n = match ? parseInt(match[1], 10) : 0;
    return n > m ? n : m;
  }, 0);
  const hash = Date.now().toString(36).slice(-4);
  return `PUR-${String(max + 1).padStart(3, "0")}-${hash}`;
};

// Build a local-midnight Date from a "YYYY-MM-DD" (or "YYYY-MM-DD ...") string.
// Avoids the UTC/local mismatch where new Date("2026-05-24") is UTC midnight
// but new Date("2026-05-24 12:00") is local — diffing them mixes offsets.
const localMidnight = (dateStr) => {
  if (!dateStr) return null;
  const [y, m, d] = String(dateStr).split(/[ T]/)[0].split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
};

// Expiry helpers
export const daysUntilExpiry = (dateStr) => {
  if (!dateStr) return null;
  const target = localMidnight(dateStr);
  const todayDate = localMidnight(today());
  if (!target || !todayDate) return null;
  return Math.round((target - todayDate) / (1000 * 60 * 60 * 24));
};

export const expiryStatus = (dateStr) => {
  const d = daysUntilExpiry(dateStr);
  if (d === null) return null;
  if (d < 0) return { label: "Expired", color: "red", bg: "bg-red-900/20", text: "text-red-400", days: d };
  if (d <= 30) return { label: `${d}d left`, color: "red", bg: "bg-red-900/20", text: "text-red-400", days: d };
  if (d <= 60) return { label: `${d}d left`, color: "yellow", bg: "bg-amber-900/20", text: "text-amber-400", days: d };
  return { label: `${d}d left`, color: "green", bg: "bg-emerald-900/20", text: "text-emerald-400", days: d };
};

// Overdue balance helpers
export const daysSinceInvoice = (dateStr) => {
  if (!dateStr) return 0;
  const invDate = localMidnight(dateStr);
  const todayDate = localMidnight(today());
  if (!invDate || !todayDate) return 0;
  return Math.max(0, Math.round((todayDate - invDate) / (1000 * 60 * 60 * 24)));
};

export const isOverdue = (inv) => {
  const balance = inv.total - (inv.paidAmount || 0);
  return balance > 0 && daysSinceInvoice(inv.date) >= 30;
};

// Debounce utility
export function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

// Action rate limiter
const actionTimestamps = {};
const ACTION_COOLDOWN = 1000;

export function canPerformAction(actionKey) {
  const now = Date.now();
  const lastAction = actionTimestamps[actionKey] || 0;
  if (now - lastAction < ACTION_COOLDOWN) {
    return false;
  }
  actionTimestamps[actionKey] = now;
  return true;
}

// CSV Export helper
export const exportCSV = (filename, headers, rows) => {
  const escape = (v) => {
    const s = String(v ?? "");
    return s.includes(",") || s.includes('"') || s.includes("\n") 
      ? `"${s.replace(/"/g, '""')}"` 
      : s;
  };
  const csv = [headers.join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

// ── Amount in Words (Indian Numbering System) ─────────────────────────────────
export const amountInWords = (num) => {
  if (num === 0) return "Zero Rupees Only";
  
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  
  const numToWords = (n) => {
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
    if (n < 1000) return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + numToWords(n % 100) : '');
    if (n < 100000) return numToWords(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 ? ' ' + numToWords(n % 1000) : '');
    if (n < 10000000) return numToWords(Math.floor(n / 100000)) + ' Lakh' + (n % 100000 ? ' ' + numToWords(n % 100000) : '');
    return numToWords(Math.floor(n / 10000000)) + ' Crore' + (n % 10000000 ? ' ' + numToWords(n % 10000000) : '');
  };
  
  const rupees = Math.floor(num);
  const paise = Math.round((num - rupees) * 100);
  
  let result = numToWords(rupees) + ' Rupees';
  if (paise > 0) result += ' and ' + numToWords(paise) + ' Paise';
  return result + ' Only';
};

// ── State Code to State Name ──────────────────────────────────────────────────
export const stateCodeToName = {
  "01": "Jammu & Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh",
  "05": "Uttarakhand", "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh",
  "10": "Bihar", "11": "Sikkim", "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur",
  "15": "Mizoram", "16": "Tripura", "17": "Meghalaya", "18": "Assam", "19": "West Bengal",
  "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh", "24": "Gujarat",
  "27": "Maharashtra", "29": "Karnataka", "30": "Goa", "32": "Kerala", "33": "Tamil Nadu",
  "34": "Puducherry", "36": "Telangana", "37": "Andhra Pradesh"
};

// ── Image Compression ─────────────────────────────────────────────────────────
export function compressImage(file, maxWidth = 200, quality = 0.6) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

// ── Goods receipt ─────────────────────────────────────────────────────────────
// A purchase line is stock the shop has agreed to buy. It becomes real stock
// when it is RECEIVED, which is a separate event from recording the bill.
//
// Legacy data carries no `received` flag at all, and every one of those lines
// was credited to stock the moment its purchase was saved — that was the old
// behaviour. So `undefined` means received, and only an explicit `false` means
// awaiting delivery. That is the backfill: no migration to run, and no
// historical purchase suddenly reappearing as outstanding.

/** Has this purchase line physically arrived? */
export const lineReceived = (line) => line?.received !== false;

/** Receipt progress for a whole purchase. */
export const receiptStatus = (purchase) => {
  const lines = Array.isArray(purchase?.items) ? purchase.items : [];
  const received = lines.filter(lineReceived).length;
  return {
    total: lines.length,
    received,
    pending: lines.length - received,
    complete: lines.length > 0 && received === lines.length,
  };
};

/** Purchases still waiting on some or all of their goods. */
export const pendingReceipts = (purchases = []) =>
  purchases.filter((p) => receiptStatus(p).pending > 0);
