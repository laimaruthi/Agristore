// ── GST reporting period ──────────────────────────────────────────────────────
// GST-wise Sales needs its own period, separate from whatever the surrounding
// page is filtered to. Two reasons:
//
//   1. GST returns are filed per calendar month, and the page filters only
//      offer "This Month" — meaning the *current* one. Pulling last month's
//      figures, which is what you actually file, required typing two custom
//      dates by hand.
//   2. The Dashboard filter also drives revenue and profit panels. Changing
//      the period to check a GST figure shouldn't move everything else.
//
// Shared by the Dashboard and Reports so the two can never disagree about
// what a period means.

import { useState, useMemo, useCallback } from "react";

/** "2026-11" for the month a date string falls in. Tolerates "YYYY-MM-DD HH:mm". */
export const monthOf = (dateStr) => datePart(dateStr).slice(0, 7);

/** "YYYY-MM-DD" out of a date string or timestamp, local time. */
export function datePart(dateStr) {
  if (!dateStr) return "";
  const s = String(dateStr);
  // Already a date-first string — split rather than parse, so a timestamp
  // like "2026-11-29 00:09" isn't shifted a day by timezone handling.
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.split(" ")[0].split("T")[0];
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const currentMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];

export function formatMonth(ym) {
  const [y, m] = String(ym || "").split("-");
  const i = Number(m) - 1;
  return MONTH_NAMES[i] ? `${MONTH_NAMES[i]} ${y}` : ym || "—";
}

/**
 * @returns period state, a predicate, a filter for invoice lists, and a label
 *          suitable for headings and export filenames.
 */
export function useGstPeriod(initialMode = "month") {
  const [mode, setMode] = useState(initialMode);   // "month" | "custom" | "all"
  const [month, setMonth] = useState(currentMonth);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const inPeriod = useCallback((dateStr) => {
    const d = datePart(dateStr);
    if (!d) return false;
    if (mode === "month") return month ? d.startsWith(month) : true;
    // An incomplete custom range matches nothing rather than everything —
    // silently reporting all-time while the user is mid-entry would be worse.
    if (mode === "custom") return Boolean(from && to) && d >= from && d <= to;
    return true;
  }, [mode, month, from, to]);

  const filter = useCallback(
    (invoices) => (invoices || []).filter((i) => inPeriod(i?.date)),
    [inPeriod]
  );

  const label = useMemo(() => {
    if (mode === "month") return formatMonth(month);
    if (mode === "custom") return from && to ? `${from} to ${to}` : "Select a date range";
    return "All time";
  }, [mode, month, from, to]);

  /** Filesystem-safe version of the label, for export filenames. */
  const slug = useMemo(() => {
    if (mode === "month") return month || "all";
    if (mode === "custom") return from && to ? `${from}_to_${to}` : "range";
    return "all-time";
  }, [mode, month, from, to]);

  const incomplete = mode === "custom" && !(from && to);

  return { mode, setMode, month, setMonth, from, setFrom, to, setTo,
           filter, inPeriod, label, slug, incomplete };
}
