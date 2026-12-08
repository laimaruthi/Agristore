// ── Motion on the surfaces people look at all day ────────────────────────────
// Two families, with opposite constraints, which is why they move differently.
//
// ROW ACTIONS. Twenty-five rows with five buttons each: 129 were on screen
// when this was measured. Nothing there may move on its own — motion that
// looks like polish on one button is a flickering wall on a hundred, and the
// eye cannot pick a target out of it. So all of it is a response to the
// pointer, and uses only transform and opacity so a hundred idle buttons cost
// nothing.
//
// SUMMARY TILES. Four to six, once at the top, read first on arriving. They
// get an entrance — a stagger that walks the eye along the figures in reading
// order — and then stop. It runs once. A figure that pulses is a figure you
// stop trusting.

import { describe, it, expect } from "vitest";
import fs from "fs";

const css = fs.readFileSync("src/index.css", "utf8");
// The end marker is searched for AFTER the start, not globally. index.css has
// several prefers-reduced-motion blocks, so a plain indexOf found one near the
// top of the file and the slice came back empty — two assertions then passed
// against "" without testing anything.
const section = (from, to) => {
  const a = css.indexOf(from);
  if (a === -1) throw new Error(`section start not found: ${from}`);
  const b = css.indexOf(to, a + from.length);
  if (b === -1) throw new Error(`section end not found after start: ${to}`);
  return css.slice(a, b);
};

describe("row actions stay still until pointed at", () => {
  const rules = section(".row-actions button {", "@media (prefers-reduced-motion: reduce) {\n  .row-actions");

  it("has no animation in its resting state", () => {
    const base = section(".row-actions button {", ".row-actions button:hover");
    expect(base).not.toMatch(/animation:/);
  });

  it("animates only on hover, focus and press", () => {
    expect(rules).toMatch(/\.row-actions button:hover/);
    expect(rules).toMatch(/:focus-visible/);
    expect(rules).toMatch(/\.row-actions button:active/);
  });

  it("moves only compositor properties", () => {
    // transform and opacity do not trigger layout or paint. With 129 buttons
    // on a page, animating width, top or box-shadow geometry would be felt.
    const moved = [...rules.matchAll(/transition:\s*([^;]+);/g)].map((m) => m[1]).join(" ");
    expect(moved).toMatch(/transform/);
    expect(moved).not.toMatch(/\b(width|height|top|left|margin|padding)\b/);
  });

  it("offers nothing on a disabled button", () => {
    expect(rules).toMatch(/\.row-actions button:disabled\s*\{[^}]*transform:\s*none/);
  });

  it("keeps the ripple inside the pill", () => {
    const base = section(".row-actions button {", ".row-actions button:hover");
    expect(base).toMatch(/overflow:\s*hidden/);
  });
});

describe("summary tiles arrive once and then settle", () => {
  const tile = section(".cv-metric {\n  animation", ".cv-metric:nth-child(1)");

  it("staggers so the row is read left to right", () => {
    const delays = [...css.matchAll(/\.cv-metric:nth-child\((\d)\)\s*\{\s*animation-delay:\s*(\d+)ms/g)]
      .map((m) => Number(m[2]));
    expect(delays.length).toBeGreaterThanOrEqual(6);
    for (let i = 1; i < delays.length; i++) expect(delays[i]).toBeGreaterThan(delays[i - 1]);
  });

  it("runs once — it does not loop", () => {
    expect(tile).not.toMatch(/infinite/);
  });

  it("fills BACKWARDS, so a tile can still lift afterwards", () => {
    // With `forwards` the last keyframe keeps applying and its
    // `transform: none` outranks the hover rule — tiles would arrive
    // correctly and then refuse to lift for the rest of the session.
    expect(tile).toMatch(/backwards/);
    expect(tile).not.toMatch(/forwards/);
  });
});

describe("glow is a signal, not decoration", () => {
  it("is not applied to every tile at rest", () => {
    // This component's own rule: a tile that needs attention gets a BORDER,
    // not a fill, because one filled tile among outlined ones reads as
    // urgent. Light all six and the one that matters stops standing out.
    const base = section(".cv-metric {\n  animation", ".cv-metric:nth-child(1)");
    expect(base).not.toMatch(/box-shadow:\s*0 0/);
  });

  it("brightens under the pointer without pretending to be a button", () => {
    // A lift is a promise. These tiles are plain divs — no onClick, no role,
    // no tabIndex — so raising them offers a click that is not there. The
    // Dashboard's counts ARE buttons and do lift; that difference has to
    // stay legible.
    const hover = section(".cv-metric:hover {", "/* RED, matching the border");
    expect(hover).toMatch(/border-color:\s*var\(--t-accent-from\)/);
    expect(hover).not.toMatch(/transform/);
    expect(hover).not.toMatch(/translateY/);
  });

  it("keeps the lift for the tiles that really are buttons", () => {
    const dash = fs.readFileSync("src/pages/Dashboard.jsx", "utf8");
    const tile = dash.slice(dash.indexOf("function KpiTile"), dash.indexOf("function KpiTile") + 700);
    expect(tile).toMatch(/<button/);
    expect(tile).toMatch(/hover:scale-105/);
    expect(tile).toMatch(/cursor-pointer/);
  });

  it("is kept, stronger and STATIC, for a tile that is flagging something", () => {
    // Scoped past the pre-existing border rule to the glow block.
    // Scoped to the RESTING block only. Ending the slice at the
    // reduced-motion block let it run past into :hover, whose box-shadow
    // still named red — so swapping the resting glow to amber passed.
    const alert = section("/* RED, matching the border", ".cv-metric.is-alert:hover");
    expect(alert).toMatch(/box-shadow:[^;]*--t-accent-red/);
    expect(alert).not.toMatch(/--t-accent-amber/);
    expect(alert).not.toMatch(/animation|infinite/);
  });

  it("never swaps an alert's colour for the accent on hover", () => {
    // The colour IS the message there.
    // It must keep the SAME colour it already uses for the border, not swap
    // to the accent — and not to a different warning colour either, which is
    // what this first caught: a red border with an amber halo.
    const alertHover = section(".cv-metric.is-alert:hover {", "@media (prefers-reduced-motion");
    expect(alertHover).toMatch(/border-color:\s*var\(--t-accent-red\)/);
  });
});

describe("both families stand down when asked", () => {
  it("for reduced motion", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.row-actions button/);
    const tiles = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)", css.indexOf(".cv-metric:hover")));
    expect(tiles.slice(0, 220)).toMatch(/\.cv-metric\s*\{\s*animation:\s*none/);
  });

  it("and in print", () => {
    expect(css).toMatch(/@media print\s*\{\s*\.row-actions button::after\s*\{\s*display:\s*none/);
  });
});

describe("the expanded customer panel stays readable", () => {
  const src = fs.readFileSync("src/pages/CustomersPage.jsx", "utf8");

  it("sits on the panel surface the contrast suite validates", () => {
    // It used bg-emerald-950/40, which the theme bridge repaints as an ACCENT
    // TINT — a vivid mint at 18% under the Electric accent. That lifted the
    // ground beneath it to rgb(23,85,53) and put the four stat labels at
    // 4.40:1, under the floor. surface-solid is the "panel" ground
    // theme-contrast.test.js already checks every text utility against, so
    // everything inside passes by construction on all fifteen themes.
    // Measured after: 22 text elements, none below AA, worst 7.02:1.
    // The <tr> tag itself, not the block around it: the comment explaining
    // this fix names the old class, and a looser slice matched its own
    // documentation.
    const open = src.indexOf("isExpanded && invCount > 0");
    const trStart = src.indexOf("<tr", open);
    const tr = src.slice(trStart, src.indexOf(">", trStart) + 1);
    expect(tr).toMatch(/background:\s*"var\(--t-surface-solid\)"/);
    expect(tr).not.toMatch(/bg-emerald-950/);
  });

  it("uses a surface every theme actually defines", async () => {
    const { THEMES, buildCSS } = await import("../utils/theme");
    for (const [key, t] of Object.entries(THEMES)) {
      expect(buildCSS(t, ""), `${key} is missing --t-surface-solid`).toContain("--t-surface-solid:");
    }
  });
});
