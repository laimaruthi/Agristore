// ── PAID stamp ────────────────────────────────────────────────────────────────
// A round rubber stamp, struck across the document as a watermark. It appears
// on the printed page, the downloaded PDF and the PDF sent over WhatsApp,
// because it lives inside the #invoice-print / #purchase-print node that all
// three render from.
//
// It is shown ONLY when the balance is actually zero. That is the whole point
// of a stamp: it is a claim about the document, and a "PAID" mark on a bill
// with ₹200 still owing is worse than no mark at all — the customer keeps the
// PDF, and it is evidence. Partial payments get nothing; the payment summary
// already states what was paid and what is left.
//
// Why it is drawn rather than typeset:
//  • The curved top text needs a real path. SVG <textPath> is the only way to
//    set type around a circle without shipping an image.
//  • It scales to any size without going soft, which matters because the PDF
//    is rendered at print resolution, not screen.
//  • It is one element, so the whole mark can be rotated and faded as a unit.

import { fmtDate } from "../utils/helpers";

/**
 * @param {number} total   invoice/purchase total
 * @param {number} paid    amount received so far
 * @param {string} [date]  when it was settled — the last payment, if known
 * @param {string} [label] "PAID" for a sale, "SETTLED" for money paid out
 * @param {string} [storeName] curved around the top of the stamp
 */
export default function PaidStamp({ total, paid, date, label = "PAID", storeName }) {
  // Half a paisa of tolerance, the same as the rest of the app uses when
  // deciding whether a bill is closed. Floating point from per-line tax means
  // an exactly-settled bill can land a fraction either side of zero.
  const settled = Number(total) - Number(paid || 0) <= 0.005;
  if (!settled) return null;

  // The curve is cosmetic, so a long store name is trimmed rather than
  // allowed to wrap around and collide with itself at the bottom of the arc.
  const arc = (storeName || "").trim().toUpperCase().slice(0, 26);

  // ── Making the name fit the arc ────────────────────────────────────────
  // The arc is a semicircle of radius 68, so 213.7 units of path. At the
  // stamp's type settings "UZHAVAN AGRO CENTER" measures 234.3 — twenty
  // units too wide — and SVG does not wrap or shrink text on a path: it
  // simply runs off both ends. The stamp read "ZHAVAN AGRO CENTE", losing a
  // letter at each end, which on a document that carries the shop's name as
  // its mark of authority is worse than it sounds.
  //
  // Estimated rather than measured, so it behaves identically wherever this
  // renders — screen, print, and the PDF export, which prints this same DOM.
  // The estimate only decides WHETHER to constrain; the constraint itself is
  // exact, because textLength fits the glyphs to the length given.
  const ARC_LENGTH = 206;                       // 213.7 less a hair of margin
  const PER_CHAR = 0.62 * 15 + 2.5;             // glyph width + letter-spacing
  const needsFit = arc.length * PER_CHAR > ARC_LENGTH;
  const fitProps = needsFit
    ? { textLength: ARC_LENGTH, lengthAdjust: "spacingAndGlyphs" }
    : {};

  return (
    <div className="paid-stamp" aria-hidden="true">
      <svg viewBox="0 0 200 200" className="paid-stamp-svg">
        <defs>
          {/* Left-to-right over the top of the circle, so the curved text sits
              upright for the reader. */}
          <path id="paid-stamp-arc" d="M 32 100 A 68 68 0 0 1 168 100" fill="none" />
        </defs>

        {/* Two rules, the way a real stamp reads. A single ring looks like a
            chart element rather than something struck onto the page. */}
        <circle cx="100" cy="100" r="94" className="paid-stamp-ring" strokeWidth="5" />
        <circle cx="100" cy="100" r="82" className="paid-stamp-ring" strokeWidth="2" />

        {arc && (
          <text className="paid-stamp-arc-text">
            <textPath href="#paid-stamp-arc" startOffset="50%" textAnchor="middle" {...fitProps}>
              {arc}
            </textPath>
          </text>
        )}

        <text x="100" y="104" className="paid-stamp-word" textAnchor="middle">{label}</text>

        {/* The rules either side of the date are what stop the lower half of
            the stamp reading as empty. */}
        <line x1="46" y1="122" x2="154" y2="122" className="paid-stamp-rule" />
        {date && (
          <text x="100" y="140" className="paid-stamp-date" textAnchor="middle">{fmtDate(date)}</text>
        )}
        <text x="100" y="160" className="paid-stamp-mark" textAnchor="middle">★ ★ ★</text>
      </svg>
    </div>
  );
}
