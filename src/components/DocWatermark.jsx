// ── Document watermark ────────────────────────────────────────────────────────
// Renders the store mark faintly behind an invoice or purchase document.
// Takes the image as a prop rather than importing the app icon directly, so a
// store-uploaded logo can replace it later without touching the templates.

export default function DocWatermark({ src }) {
  if (!src) return null;
  return (
    <div className="doc-watermark" aria-hidden="true">
      <img src={src} alt="" />
    </div>
  );
}
