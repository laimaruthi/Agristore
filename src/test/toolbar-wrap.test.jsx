// ── Toolbars must not crush their own buttons ────────────────────────────────
// Reported from the invoice document at a narrow window: the header read
// "Invoice / INV- / 015" over three lines, "Download PDF" over two, and
// "Simple" — a single word — broken into four, one letter per line. Measured
// at a 1100px window, buttons in the same row ranged from 28px to 62px tall.
//
// The cause is flexbox doing what it is told: a flex item may shrink below
// its content width unless stopped, and once it does, the text inside wraps
// wherever it can. A button should hold its size and let the ROW wrap.
//
// jsdom has no layout engine, so these pin the declarations that decide it.
// The measurements above come from the running app; after the fix every
// button sits at 28-32px at 900, 1100 and 1400px, with no wrapped labels.

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Btn } from "../components/UIComponents";

describe("a button in a tight row", () => {
  it("keeps its label on one line", () => {
    render(<Btn size="sm">⬇ Download PDF</Btn>);
    expect(screen.getByRole("button").className).toMatch(/\bwhitespace-nowrap\b/);
  });

  it("is NOT made rigid, which would wreck the table action columns", () => {
    // nowrap already stops the crushing: a flex item's automatic minimum size
    // is its min-content width, which with nowrap is the whole label.
    // Adding shrink-0 on top was redundant here and actively harmful — every
    // ACTIONS column narrowed from 224px to 114px and its five buttons landed
    // on five separate lines, turning 91px invoice rows into 231px ones.
    render(<Btn size="sm">⬇ Download PDF</Btn>);
    expect(screen.getByRole("button").className).not.toMatch(/\bshrink-0\b/);
  });

  it("still lays its icon beside the text", () => {
    const cls = (render(<Btn>Go</Btn>), screen.getByRole("button").className);
    expect(cls).toMatch(/\binline-flex\b/);
    expect(cls).toMatch(/\bitems-center\b/);
  });
});

describe("the document toolbars", () => {
  const source = (p) => require("fs").readFileSync(p, "utf8");

  it.each([
    ["src/pages/InvoicesPage.jsx", "Invoice {sel.id}"],
    ["src/pages/PurchasesPage.jsx", "Purchase {sel.id}"],
  ])("%s wraps rather than squeezing", (file, title) => {
    const src = source(file);
    const i = src.indexOf(title);
    expect(i, `${title} not found`).toBeGreaterThan(-1);
    // The toolbar is the flex row that contains the title.
    const before = src.slice(Math.max(0, i - 900), i);
    expect(before, "outer row must wrap").toMatch(/flex flex-wrap items-center justify-between/);
    // And the title must not break mid-token the way "INV-015" did.
    const titleLine = src.slice(i - 200, i);
    expect(titleLine).toMatch(/whitespace-nowrap/);
  });

  it("lets the action group wrap too", () => {
    for (const file of ["src/pages/InvoicesPage.jsx", "src/pages/PurchasesPage.jsx"]) {
      expect(source(file), file).toMatch(/className="flex flex-wrap gap-2 items-center"/);
    }
  });
});

describe("the ACTIONS column in a list", () => {
  const source = (p) => require("fs").readFileSync(p, "utf8");
  const LISTS = [
    "src/pages/InvoicesPage.jsx",
    "src/pages/ItemsPage.jsx",
    "src/pages/PurchasesPage.jsx",
    "src/pages/CustomersPage.jsx",
  ];

  it.each(LISTS)("%s keeps its row of buttons on one line", (file) => {
    // This column is the narrowest in a wide table, so letting it wrap put
    // every button on its own row. Measured before: Items 199px rows for five
    // 30px buttons, Purchase History 197px, Customers 127px, Invoices 195px.
    // After: 81px, 55px, 73px and 69px, one row of buttons each.
    const src = source(file);
    // Asserted as properties, not as one exact class string: the holder also
    // carries `row-actions` for the hover and press behaviour, and a test
    // pinned to the literal broke the moment that was added without anything
    // actually regressing.
    // Found by its own marker rather than by "a flex row with gap-1.5":
    // PurchasesPage has another such row earlier in the file, and the loose
    // match picked that one up instead of the actions cell.
    const holder = src.match(/className="[^"]*\brow-actions\b[^"]*"/);
    expect(holder, "actions holder not found").toBeTruthy();
    expect(holder[0], "actions row must not wrap").toMatch(/\bflex-nowrap\b/);
    expect(holder[0], "the wrapping version must be gone").not.toMatch(/\bflex-wrap\b/);
  });
});
