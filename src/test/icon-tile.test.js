// ── Icon tile sizing ──────────────────────────────────────────────────────────
// A glyph in a coloured square inherits 16px body type and a 24px line box. In
// a 40px tile that is a 16px mark filling 40% of the box, centred on the LINE
// rather than the glyph — which was reported as the icons being "not fully
// visible". They were never clipped; they were simply too small, and the dead
// space under a high-sitting emoji read as a cut-off bottom edge.
//
// These are source scans rather than render tests on purpose: jsdom does not
// apply the real stylesheet, so a computed-style assertion would pass whatever
// index.css actually said. What can break here is a refactor dropping the class
// off a tile, or the rule losing the half of it that does the work — and both
// are visible in the source.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p) => readFileSync(resolve(root, p), "utf8");

const css = read("src/index.css");

/** The body of a single-line `.selector { ... }` rule. */
const ruleBody = (selector) => {
  const m = css.match(
    new RegExp(`^\\s*\\${selector}\\b[^{]*\\{([^}]*)\\}`, "m")
  );
  return m ? m[1] : null;
};

describe("icon tile sizing rule", () => {
  for (const [sel, px] of [[".icon-tile", 1.375], [".icon-tile-sm", 1.125]]) {
    describe(sel, () => {
      it("exists", () => {
        expect(ruleBody(sel), `${sel} missing from index.css`).toBeTruthy();
      });

      it("sets an explicit font-size in rem", () => {
        const body = ruleBody(sel);
        // rem, not px: the tile is sized in rem too (w-10 = 2.5rem), so a px
        // glyph would shrink relative to its square as the app's text-size
        // control scales type up.
        expect(body).toMatch(new RegExp(`font-size:\\s*${px}rem`));
      });

      it("sets line-height:1 so flex centres the glyph, not the line box", () => {
        // This is the half that fixes the vertical offset. Without it the
        // inherited 24px line box is what gets centred, and an emoji — which
        // sits high in its em box — lands above the optical centre.
        expect(ruleBody(sel)).toMatch(/line-height:\s*1\b/);
      });
    });
  }
});

describe("every glyph tile carries a sizing class", () => {
  // A div that is a square, centres its content, and holds a short text glyph
  // (emoji or a character like "%") rather than an <img> or <svg>.
  const SQUARE = /className=\{?[`"][^`"]*\bw-(\d+) h-\1 rounded-(?:xl|lg|full)[^`"]*\bflex items-center justify-center[^`"]*[`"]\}?[^>]*>([^<{]{1,4})</g;

  for (const file of [
    "src/pages/Dashboard.jsx",
    "src/pages/PurchasesPage.jsx",
  ]) {
    it(`${file} sizes its glyph tiles`, () => {
      const src = read(file);
      const missing = [];
      for (const m of src.matchAll(SQUARE)) {
        const [whole, , glyph] = m;
        if (!glyph.trim()) continue;              // empty container, not a glyph
        // An explicit Tailwind text-* size is equally fine — it is the absence
        // of ANY size that is the bug.
        const sized = /\bicon-tile(-sm)?\b|\btext-(lg|xl|2xl|3xl)\b/.test(whole);
        if (!sized) missing.push(`${glyph.trim()} :: ${whole.slice(0, 90)}`);
      }
      expect(missing, `unsized glyph tiles:\n${missing.join("\n")}`).toEqual([]);
    });
  }

  it("finds the tiles at all (guards the regex itself)", () => {
    // If the markup is refactored past this pattern the test above would pass
    // vacuously, which is worse than failing.
    const found = [...read("src/pages/Dashboard.jsx").matchAll(SQUARE)];
    expect(found.length).toBeGreaterThanOrEqual(5);
  });
});
