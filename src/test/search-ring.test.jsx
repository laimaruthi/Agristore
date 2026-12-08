// ── The running border on the global search ──────────────────────────────────
// A light travelling around the field's edge, in the theme's own accents.
//
// The first attempt was a rotating conic-gradient, which is the recipe you
// find everywhere and is wrong for this shape. A conic sweep is ANGULAR: on
// the 229x38 search box the colour bands bunched at the short ends and
// stretched thin along the long ones, so it read as a circle wiping across a
// rectangle — which is exactly how it was reported.
//
// It strokes the real perimeter now. jsdom has no layout or animation engine,
// so these assert the decisions; the behaviour was measured in the app, where
// the dash offset advanced -60.9 → -85.9 over 800ms and the stroke tracked
// the field at 224x36.

import { describe, it, expect } from "vitest";
import fs from "fs";
import { THEMES, buildCSS } from "../utils/theme";

const css = fs.readFileSync("src/index.css", "utf8");
const jsx = fs.readFileSync("src/components/HeaderTools.jsx", "utf8");
const comet = css.slice(css.indexOf(".search-ring-comet"), css.indexOf("@keyframes search-ring-run"));

describe("it follows the border, not an angle", () => {
  it("strokes a path rather than filling a gradient", () => {
    // The whole point of the rewrite.
    expect(comet).toMatch(/stroke:\s*url\(#search-ring-gradient\)/);
    expect(comet).toMatch(/fill:\s*none/);
    expect(css).not.toMatch(/conic-gradient\([^)]*--t-accent/);
  });

  it("renormalises the perimeter, so width cannot change the speed", () => {
    // pathLength="100" makes the dash lengths percentages of the perimeter.
    // Without it they are absolute units, and the light would run at a
    // different speed and size the moment the field's width changed.
    // Checked on the <rect> itself. A first version of this test searched
    // the whole file and matched the words in the comment above it, so
    // deleting the actual attribute still passed.
    const rect = jsx.slice(jsx.indexOf("<rect"), jsx.indexOf("/>", jsx.indexOf("<rect")));
    expect(rect).toMatch(/pathLength="100"/);
    expect(comet).toMatch(/stroke-dasharray:\s*22 78/);
  });

  it("runs all the way round", () => {
    const frames = css.slice(css.indexOf("@keyframes search-ring-run"));
    expect(frames.slice(0, 120)).toMatch(/stroke-dashoffset:\s*-100/);
  });

  it("rides the field's own border line rather than doubling it", () => {
    // The field's border is 1px at a 12px radius, so its centre line is 0.5px
    // in at radius 11.5. Inset by a whole pixel the stroke drew a SECOND line
    // just inside the real one and the two read as a doubled edge — which is
    // how it was reported.
    const rect = jsx.slice(jsx.indexOf("<rect"), jsx.indexOf("/>", jsx.indexOf("<rect")));
    expect(rect).toMatch(/x=\{0\.5\}/);
    expect(rect).toMatch(/y=\{0\.5\}/);
    expect(rect).toMatch(/rx="11\.5"/);
  });

  it("takes its size from a measurement, not a percentage", () => {
    // width="calc(100% - 1px)" resolved to 225px inside a 229px box in
    // Chromium — the HEIGHT resolved correctly and the width did not — so the
    // stroke stopped 4px short of the right edge. A ResizeObserver gives the
    // real box and keeps it right when the header or text size changes.
    const rect = jsx.slice(jsx.indexOf("<rect"), jsx.indexOf("/>", jsx.indexOf("<rect")));
    expect(rect).not.toMatch(/calc\(/);
    expect(rect).toMatch(/width=\{Math\.max\(0, ringBox\.w - 1\)\}/);
    expect(rect).toMatch(/height=\{Math\.max\(0, ringBox\.h - 1\)\}/);
    expect(jsx).toMatch(/new ResizeObserver/);
  });
});

describe("the colours are the theme's", () => {
  it("every stop is an accent token", () => {
    const defs = jsx.slice(jsx.indexOf("search-ring-gradient"), jsx.indexOf("</linearGradient>"));
    const stops = [...defs.matchAll(/stopColor="([^"]+)"/g)].map((m) => m[1]);
    expect(stops.length).toBeGreaterThanOrEqual(4);
    for (const stop of stops) expect(stop).toMatch(/^var\(--t-accent-/);
  });

  it("every theme defines the tokens it uses", () => {
    const defs = jsx.slice(jsx.indexOf("search-ring-gradient"), jsx.indexOf("</linearGradient>"));
    const tokens = [...defs.matchAll(/var\((--t-accent-[\w-]+)\)/g)].map((m) => m[1]);
    for (const [key, t] of Object.entries(THEMES)) {
      const sheet = buildCSS(t, "");
      for (const token of tokens) expect(sheet, `${key} is missing ${token}`).toContain(`${token}:`);
    }
  });
});

describe("it knows when to stop", () => {
  it("holds still for anyone who asked for less motion", () => {
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)", css.indexOf(".search-ring-comet")));
    expect(reduced.slice(0, 160)).toMatch(/\.search-ring-comet\s*\{\s*animation:\s*none/);
  });

  it("is not printed", () => {
    expect(css).toMatch(/@media print\s*\{\s*\.search-ring-svg\s*\{\s*display:\s*none/);
  });

  it("is quiet until you reach for it", () => {
    const svg = css.slice(css.indexOf(".search-ring-svg"), css.indexOf(".search-ring:hover"));
    expect(svg).toMatch(/opacity:\s*\.4/);
    const bright = css.slice(css.indexOf(".search-ring:hover"), css.indexOf(".search-ring-comet"));
    expect(bright).toMatch(/focus-within/);
    expect(bright).toMatch(/opacity:\s*1/);
  });

  it("never swallows a click meant for the field", () => {
    const svg = css.slice(css.indexOf(".search-ring-svg"), css.indexOf(".search-ring:hover"));
    expect(svg).toMatch(/pointer-events:\s*none/);
  });

  it("is hidden from screen readers — it carries no information", () => {
    expect(jsx).toMatch(/className="search-ring-svg" aria-hidden="true"/);
  });
});
