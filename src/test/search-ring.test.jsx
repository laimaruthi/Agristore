// ── The running border on the global search ──────────────────────────────────
// A ring of the theme's accents turning around the search field.
//
// jsdom has no layout or animation engine and does not implement @property,
// so these assert the decisions in the stylesheet. The behaviour was measured
// in the running app instead: the registered angle advanced 329° → 23° over
// 900ms, and the ring sat at 0.35 opacity at rest and 0.9 on focus.

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import fs from "fs";
import { THEMES, buildCSS } from "../utils/theme";

const css = fs.readFileSync("src/index.css", "utf8");
const ringBlock = css.slice(css.indexOf(".search-ring::before"), css.indexOf(".search-ring:hover"));

describe("the ring itself", () => {
  it("registers the angle, or it cannot turn", () => {
    // An unregistered custom property is just a string: CSS cannot
    // interpolate it, so the gradient would jump from 0deg to 360deg at the
    // end of each cycle instead of rotating.
    expect(css).toMatch(/@property\s+--search-angle/);
    expect(css).toMatch(/syntax:\s*"<angle>"/);
    expect(css).toMatch(/@keyframes search-ring-spin/);
  });

  it("is masked down to a ring, not painted behind the field", () => {
    // The field's own background is translucent on most themes, so an
    // unmasked conic gradient would show through the text.
    // Both spellings: -webkit-mask-composite takes `xor`, the standard
    // property takes `exclude`. Chromium honours the prefixed one, so
    // dropping the standard line breaks nothing HERE and would quietly ship
    // a field with the gradient behind its text everywhere else.
    expect(ringBlock).toMatch(/-webkit-mask-composite:\s*xor/);
    expect(ringBlock).toMatch(/\n\s*mask-composite:\s*exclude/);
    expect(ringBlock).toMatch(/padding:/);
  });

  it("never swallows a click meant for the input", () => {
    expect(ringBlock).toMatch(/pointer-events:\s*none/);
  });
});

describe("the colours are the theme's, not a pasted rainbow", () => {
  it("is built from accent tokens", () => {
    for (const token of ["--t-accent-from", "--t-accent-to", "--t-accent-blue", "--t-accent-amber", "--t-accent-green"]) {
      expect(ringBlock, token).toContain(`var(${token})`);
    }
  });

  it("has no hardcoded colours that would ignore the theme", () => {
    // Only the gradient is checked. The mask uses linear-gradient(#000 0 0)
    // as a stencil, where the colour is irrelevant — only its alpha is read —
    // so a literal there is not a theme violation.
    const gradient = ringBlock.slice(ringBlock.indexOf("conic-gradient"), ringBlock.indexOf(");", ringBlock.indexOf("conic-gradient")));
    expect(gradient).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(gradient).not.toMatch(/\brgba?\(/);
    expect(gradient).toMatch(/var\(--t-accent/);
  });

  it("every theme actually defines the tokens it uses", () => {
    // A token the theme never declares resolves to nothing and that stop
    // silently drops out of the gradient.
    for (const [key, t] of Object.entries(THEMES)) {
      const sheet = buildCSS(t, "");
      for (const token of ["--t-accent-from", "--t-accent-to", "--t-accent-blue", "--t-accent-amber", "--t-accent-green"]) {
        expect(sheet, `${key} is missing ${token}`).toContain(`${token}:`);
      }
    }
  });
});

describe("it knows when to stop", () => {
  it("holds still for anyone who asked for less motion", () => {
    // A counter runs all day with this header on screen.
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)", css.indexOf(".search-ring")));
    expect(reduced.slice(0, 200)).toMatch(/\.search-ring::before\s*\{\s*animation:\s*none/);
  });

  it("is not printed", () => {
    expect(css).toMatch(/@media print\s*\{\s*\.search-ring::before\s*\{\s*display:\s*none/);
  });

  it("is quiet until you reach for it", () => {
    expect(ringBlock).toMatch(/opacity:\s*\.35/);
    const bright = css.slice(css.indexOf(".search-ring:hover"), css.indexOf("@keyframes search-ring-spin"));
    expect(bright).toMatch(/focus-within/);
    expect(bright).toMatch(/opacity:\s*\.9/);
  });
});

describe("the search field wears it", () => {
  it("is applied to the field's own wrapper", () => {
    const src = fs.readFileSync("src/components/HeaderTools.jsx", "utf8");
    const i = src.indexOf('className="search-ring');
    expect(i, "search-ring class not applied").toBeGreaterThan(-1);
    // and on the element that actually wraps the input, which must be
    // positioned for the absolute ring to anchor to it
    expect(src.slice(i, i + 80)).toMatch(/relative/);
  });
});
