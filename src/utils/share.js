// ── Document sharing: PDF export + WhatsApp ───────────────────────────────────
// WhatsApp has no API for attaching a file from a desktop app — wa.me can only
// pre-fill message TEXT. So sharing is two cooperating halves: a readable text
// summary the recipient can act on immediately, and a PDF saved to disk and
// revealed in the file manager so it takes one drag to attach.

import { fmtCurrency, fmtDate, num, lineBaseR, lineCgst, lineSgst, documentTotals } from "./helpers";

const isElectron = () => typeof window !== "undefined" && window.electronAPI?.isElectron === true;

/**
 * The paste shortcut, named for the machine it is being read on.
 *
 * The toast that tells you the PDF is on the clipboard said "Ctrl+V" on every
 * platform. On a Mac that does nothing at all, so the instruction read as the
 * feature being broken — the PDF was on the clipboard the whole time and the
 * key named for pasting it did not paste.
 *
 * Falls back to Ctrl+V when the platform is unknown, which is the right guess:
 * the app ships to Windows.
 */
export function pasteShortcut() {
  const platform = (typeof window !== "undefined" && window.electronAPI?.platform)
    || (typeof navigator !== "undefined" && (navigator.userAgentData?.platform || navigator.platform))
    || "";
  return /mac|darwin/i.test(platform) ? "\u2318V" : "Ctrl+V";
}

/**
 * Indian mobile numbers are stored however the user typed them: spaces,
 * dashes, a leading 0, or already with +91. wa.me wants digits only, country
 * code included and no plus sign.
 */
export function normalizePhone(raw, defaultCountry = "91") {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return defaultCountry + digits;        // 9876543210
  if (digits.length === 11 && digits.startsWith("0")) return defaultCountry + digits.slice(1);
  if (digits.length === 12 && digits.startsWith(defaultCountry)) return digits;
  return digits;                                                    // already international
}

// WhatsApp renders *text* as bold. Keep lines short — the message is read on a phone.
const bold = (s) => `*${s}*`;
const money = (n) => fmtCurrency(n).replace(/ /g, " ");

function lineRows(items = []) {
  return items.map((l) => {
    const qty = num(l.qty);
    const each = money(num(l.price));
    return `• ${l.name} — ${qty} × ${each} = ${money(lineBaseR(l) + lineCgst(l) + lineSgst(l))}`;
  });
}

function totalsBlock(items, paidAmount) {
  const t = documentTotals(items);
  const paid = num(paidAmount);
  const balance = Math.max(0, Math.round((t.total - paid) * 100) / 100);
  const rows = [
    `Subtotal: ${money(t.subtotal)}`,
    `GST (CGST+SGST): ${money(t.totalTax)}`,
    bold(`Total: ${money(t.total)}`),
  ];
  // Only mention payment state when there is something to say about it.
  if (paid > 0 || balance > 0) {
    rows.push(`Paid: ${money(paid)}`);
    rows.push(bold(balance > 0 ? `Balance due: ${money(balance)}` : "Fully paid ✓"));
  }
  return rows;
}

/** Customer-facing invoice summary. */
export function buildInvoiceMessage(invoice, { storeName, customer } = {}) {
  const lines = [
    bold(storeName || "Agri Store"),
    `Invoice ${invoice.id} · ${fmtDate(invoice.date)}`,
  ];
  if (customer?.name) lines.push(`To: ${customer.name}`);
  lines.push("", ...lineRows(invoice.items), "", ...totalsBlock(invoice.items, invoice.paidAmount));
  lines.push("", "Thank you for your business!");
  return lines.join("\n");
}

/** Supplier-facing purchase summary — framed around what is owed to them. */
export function buildPurchaseMessage(purchase, { storeName, company } = {}) {
  const lines = [
    bold(storeName || "Agri Store"),
    `Purchase ${purchase.id} · ${fmtDate(purchase.date)}`,
  ];
  if (company?.name) lines.push(`Supplier: ${company.name}`);
  lines.push("", ...lineRows(purchase.items), "", ...totalsBlock(purchase.items, purchase.paidAmount));
  return lines.join("\n");
}

/**
 * wa.me opens the chat for a specific number, or the contact picker when we
 * have no number on file — which is better than refusing to share.
 */
export function whatsappUrl(phone, text) {
  const to = normalizePhone(phone);
  const msg = encodeURIComponent(text);
  return to ? `https://wa.me/${to}?text=${msg}` : `https://wa.me/?text=${msg}`;
}

/** Filesystem-safe name: "Invoice INV-003" → "Invoice-INV-003.pdf". */
export const pdfFileName = (prefix, id) =>
  `${prefix}-${String(id || "document")}`.replace(/[^\w.-]+/g, "-") + ".pdf";

/**
 * Save the current document view as a PDF.
 * Electron renders the window through the print stylesheet; a browser can only
 * hand the user its own print dialog, where "Save as PDF" is a destination.
 */
export async function exportPdf(suggestedName, { silent = false } = {}) {
  if (!isElectron() || !window.electronAPI.exportPDF) {
    window.print();
    return { success: true, viaPrintDialog: true };
  }
  return window.electronAPI.exportPDF(suggestedName, { silent });
}

export async function revealFile(filePath) {
  if (!isElectron() || !window.electronAPI.showItemInFolder) return { success: false };
  return window.electronAPI.showItemInFolder(filePath);
}

/**
 * Hand a URL to the OS. Inside Electron this must go through the main process:
 * window.open would otherwise spawn a bare Electron window with no WhatsApp in it.
 */
export async function openExternal(url) {
  if (isElectron() && window.electronAPI.openExternal) {
    return window.electronAPI.openExternal(url);
  }
  window.open(url, "_blank", "noopener,noreferrer");
  return { success: true };
}

/**
 * The full flow the user picked: save the PDF, reveal it, then open WhatsApp
 * with the summary ready to send.
 *
 * The PDF step is best-effort on purpose — if the user cancels the save dialog
 * we still open WhatsApp with the text, because the summary alone is useful and
 * silently doing nothing would be worse.
 */
/**
 * Put a saved PDF on the clipboard as a FILE, so the chat can be finished
 * with one paste. Returns false when the platform or the shell will not do
 * it, which is a normal outcome and not an error worth showing.
 */
export async function copyFileToClipboard(filePath) {
  if (!isElectron() || !window.electronAPI.copyFileToClipboard) return { success: false };
  try {
    return await window.electronAPI.copyFileToClipboard(filePath);
  } catch {
    return { success: false };
  }
}

/**
 * Share a document on WhatsApp.
 *
 * A wa.me link carries TEXT and nothing else — WhatsApp offers no parameter
 * for an attachment, so "open the chat with the PDF already on it" is not
 * possible from a link on any platform. What is possible is to have the file
 * already on the clipboard when the chat opens, so sending it is one paste.
 *
 * The PDF is saved either way. If the clipboard takes it, the folder is NOT
 * opened — a window popping up over the chat you are about to type in is
 * noise once the file is already in hand. If the clipboard refuses, the file
 * is revealed instead, which is the older behaviour and still works.
 */
export async function shareViaWhatsApp({ phone, message, suggestedName, withPdf = true }) {
  let pdf = { success: false, canceled: true };
  let clipboard = { success: false };

  if (withPdf) {
    // Silent: straight to Downloads, no dialog in the middle of a share.
    pdf = await exportPdf(suggestedName, { silent: true });
    if (pdf.success && pdf.filePath) {
      clipboard = await copyFileToClipboard(pdf.filePath);
      if (!clipboard.success) await revealFile(pdf.filePath);
    }
  }

  await openExternal(whatsappUrl(phone, message));
  return { ...pdf, clipboard: clipboard.success };
}
