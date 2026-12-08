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

  it("refuses to shrink below its own content", () => {
    // Without this the nowrap above just overflows instead of wrapping —
    // the label stays on one line but spills out of the button.
    render(<Btn size="sm">⬇ Download PDF</Btn>);
    expect(screen.getByRole("button").className).toMatch(/\bshrink-0\b/);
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
