// ── Thank-you note ────────────────────────────────────────────────────────────
// The closing line on every document the customer or supplier ends up holding:
// the printed page, the downloaded PDF, and the PDF sent over WhatsApp.
//
// It lives inside the #invoice-print / #purchase-print node and is NOT marked
// `no-print`, which is what makes it reach all three at once — the PDF export
// renders the same node the printer does, so there is one place to get this
// right rather than three.
//
// Styling notes, both of which matter on paper:
//  • `doc-muted` / `doc-accent` are the document's own palette classes. The
//    theme bridge deliberately does not reach inside a printed document, so a
//    themed text colour here would come out as whatever the screen theme
//    happened to be — light green on white for ten of the fourteen themes.
//  • No background fill. Backgrounds are dropped by default when printing, so
//    anything that depends on one for contrast is a gamble on the printer's
//    settings.

export default function ThankYouNote({ storeName }) {
  const name = (storeName || "").trim() || "our store";
  return (
    <div
      className="doc-thanks"
      // Spans the document rather than sitting in a column, so it reads as the
      // document signing off rather than as another field.
      style={{ marginTop: "1.5rem", paddingTop: "0.9rem", textAlign: "center" }}
    >
      <p className="doc-accent" style={{ fontSize: "0.8125rem", fontWeight: 700, margin: 0 }}>
        Growing together!
      </p>
      <p className="doc-muted" style={{ fontSize: "0.75rem", margin: "0.15rem 0 0" }}>
        Thank you for choosing {name} for your agricultural needs.
      </p>
    </div>
  );
}
