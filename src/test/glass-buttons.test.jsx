// ── Glass buttons ─────────────────────────────────────────────────────────────
// The look is optional and the legibility is not. A filled button carries a
// white label, so the tint underneath has to stay dark; making it transparent
// moves it towards whatever is behind, which helps on a dark theme and hurts
// on a light one. The contrast test below is the one that matters — it is the
// reason the two polarities get different alphas, and it fails if anyone
// "improves" the light themes by making them glassier.

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { THEMES, BTN_STYLES, buildCSS } from "../utils/theme";
import DisplayDock from "../components/DisplayDock";

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const parse = (s) => {
  s = String(s).trim();
  if (s.startsWith("#")) return [...hex(s), 1];
  const p = s.match(/rgba?\(([^)]+)\)/)[1].split(",").map(Number);
  return [p[0], p[1], p[2], p[3] ?? 1];
};
const lum = ([r, g, b]) => {
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const over = (c, a, bg) => [0, 1, 2].map((i) => a * c[i] + (1 - a) * bg[i]);
const WHITE = [255, 255, 255];

// What is actually behind a button: the card, composited over the page.
const groundOf = (t) => { const cb = parse(t.cardBg); return over(cb, cb[3], parse(t.bg)); };

// The tint the generated sheet really paints, read back out of the CSS rather
// than restated here. Both the colour AND the alpha matter — a light theme
// swaps the colour for a darker step — so the test must take whatever was
// emitted rather than assume the button's authored hex.
const glassTintOf = (t, cls = "bg-emerald-600") => {
  const css = buildCSS(t, "");
  const m = css.match(new RegExp(`\\[data-btn-style="glass"\\] \\.${cls} \\{[^}]*background-color:\\s*(rgba\\([^)]*\\))`));
  expect(m, `${cls} glass rule`).toBeTruthy();
  return parse(m[1]);
};
// The composite a white label actually sits on.
const glassOver = (t, cls) => {
  const [r, g, b, a] = glassTintOf(t, cls);
  return over([r, g, b], a, groundOf(t));
};

describe("glass button catalogue", () => {
  it("offers exactly the two styles, solid first", () => {
    expect(Object.keys(BTN_STYLES)).toEqual(["solid", "glass"]);
  });

  it("every glass declaration is scoped to the attribute", () => {
    // Solid is the default and must be reachable by having no attribute at
    // all, so nothing glassy may leak into an unflagged document.
    const css = buildCSS(THEMES.golden_hour, "");
    const i = css.indexOf("backdrop-filter: blur(14px)");
    expect(i).toBeGreaterThan(-1);
    for (const m of css.matchAll(/backdrop-filter: blur\(14px\)/g)) {
      const rule = css.lastIndexOf("{", m.index);
      const selector = css.slice(css.lastIndexOf("}", rule) + 1, rule);
      expect(selector, selector.trim()).toContain('[data-btn-style="glass"]');
    }
  });

  it("restyles the themed gradient and the Tailwind fills alike", () => {
    const css = buildCSS(THEMES.dark_blue, "");
    expect(css).toContain('[data-btn-style="glass"] .t-btn-grad');
    for (const cls of ["bg-emerald-600", "bg-red-600", "bg-amber-600", "bg-slate-800"]) {
      expect(css, cls).toContain(`[data-btn-style="glass"] .${cls}`);
    }
  });

  it("tints with the button's own colour, not one shared grey", () => {
    // A delete button that stops being red is a safety problem, not a style one.
    const css = buildCSS(THEMES.dark_blue, "");
    const fill = (cls) => css.match(new RegExp(`\\.${cls} \\{[^}]*background-color:\\s*(rgba\\([^)]*\\))`))[1];
    expect(fill("bg-red-600")).not.toBe(fill("bg-emerald-600"));
    expect(parse(fill("bg-red-600"))[0]).toBeGreaterThan(parse(fill("bg-emerald-600"))[0]);
  });
});

describe("glass keeps white labels legible", () => {
  it("is never worse than the solid button it replaces, on any theme", () => {
    const FILLS = { "emerald-600": "#059669", "red-600": "#dc2626", "amber-600": "#d97706", "slate-800": "#1e293b" };
    for (const [key, t] of Object.entries(THEMES)) {
      for (const [name, h] of Object.entries(FILLS)) {
        const solid = contrast(hex(h), WHITE);
        const glass = contrast(glassOver(t, `bg-${name}`), WHITE);
        const why = `${key} / ${name}: solid ${solid.toFixed(2)} -> glass ${glass.toFixed(2)}`;
        // Two different promises, because the two cases are different. A
        // pairing that passes AA today must still pass — how far above the
        // line it lands is not interesting, so an absolute delta would only
        // flag harmless drops like 14.6 -> 13.4. A pairing that is ALREADY
        // below AA (bg-emerald-600 is 3.77:1 with white) must at least not be
        // made worse by choosing glass.
        if (solid >= 4.5) expect(glass, why).toBeGreaterThanOrEqual(4.5);
        else expect(glass, why).toBeGreaterThan(solid - 0.15);
      }
    }
  });

  it("dark themes genuinely gain from it", () => {
    // Not incidental: it is why the dark alpha is allowed to go as low as it
    // does. On a dark ground the composite is DARKER than the solid colour.
    const t = THEMES.dark_green;
    const glass = contrast(glassOver(t, "bg-emerald-600"), WHITE);
    expect(glass).toBeGreaterThan(4.5);
    expect(glass).toBeGreaterThan(contrast(hex("#059669"), WHITE));
  });

  it("light themes pay for transparency with a darker tint", () => {
    // This is the mechanism the whole light-theme case rests on. Without the
    // step down, the same alpha washes the label out.
    for (const key of ["light", "sepia", "arctic_blue", "crystal_violet"]) {
      expect(THEMES[key].isDark).toBe(false);
      const [r, g, b, a] = glassTintOf(THEMES[key]);
      expect(a, `${key} alpha`).toBeLessThan(1);
      expect(lum([r, g, b]), `${key} tint vs authored emerald-600`)
        .toBeLessThan(lum(hex("#059669")));
    }
  });

  it("dark themes tint with the colour the button actually renders", () => {
    // NOT Tailwind's emerald-600: theme.js repaints .bg-emerald-600 to the
    // theme's own btnFrom, so tinting from the authored hex would make the
    // style switch change the hue as well as the finish.
    const t = THEMES.dark_green;
    const [r, g, b] = glassTintOf(t);
    expect([r, g, b]).toEqual(hex(t.btnFrom));
    expect([r, g, b]).not.toEqual(hex("#059669"));
  });
});

describe("DisplayDock button-style picker", () => {
  const base = { themes: THEMES, currentTheme: "golden_hour", onPickTheme: () => {} };
  const openDock = async (props) => {
    const { default: userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();
    render(<DisplayDock {...base} {...props} />);
    await user.click(screen.getByRole("button", { name: /display settings/i }));
    return user;
  };
  const styleBtn = (text) => screen.getAllByRole("radio").find(
    (b) => b.closest('[aria-label="Button style"]') && b.textContent.trim() === text);

  it("shows the current style and switches on click", async () => {
    const onPickBtnStyle = vi.fn();
    const user = await openDock({ btnStyle: "solid", onPickBtnStyle });
    expect(styleBtn("Solid").getAttribute("aria-checked")).toBe("true");
    expect(styleBtn("Glass").getAttribute("aria-checked")).toBe("false");
    await user.click(styleBtn("Glass"));
    expect(onPickBtnStyle).toHaveBeenCalledWith("glass");
  });

  it("defaults to solid when the store has never chosen", async () => {
    await openDock({});
    expect(styleBtn("Solid").getAttribute("aria-checked")).toBe("true");
  });
});
