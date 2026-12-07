// ── Backdrop: patterns & gradients ────────────────────────────────────────────
// Two independent axes (light and texture) composed into one background-image
// on .app-bg, on top of which an uploaded photo still has to sit.
//
// The risky parts are all composition: layer ORDER (an uploaded photo must stay
// on top, or choosing a pattern silently hides the user's own image), layer
// COUNT (background-size/position/repeat are parallel lists — one short entry
// shifts every layer after it), and ENCODING (the SVG tiles go through
// encodeURIComponent, where a stray %23 becomes %2523 and the layer renders as
// nothing at all).

import { describe, it, expect, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { THEMES, BG_PATTERNS, BG_GRADIENTS, buildCSS } from "../utils/theme";
import DisplayDock from "../components/DisplayDock";

const css = (themeKey = "golden_hour", bgImage = "") => buildCSS(THEMES[themeKey], bgImage);

// background-image: a,b,c — split on top-level commas only, since
// gradient()/url() arguments are full of their own.
const splitLayers = (s) => {
  const out = []; let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
};

const appBgRule = (text) => {
  const i = text.indexOf(".app-bg {");
  expect(i).toBeGreaterThan(-1);
  return text.slice(i, text.indexOf("}", i));
};

const decl = (rule, prop) => {
  const m = rule.match(new RegExp(`(?:^|[;{\\s])${prop}\\s*:([^;]+)`));
  return m ? m[1].trim() : null;
};

describe("backdrop option catalogue", () => {
  it("every option is reachable as its own attribute rule, in every theme", () => {
    for (const key of Object.keys(THEMES)) {
      const text = css(key);
      for (const p of Object.keys(BG_PATTERNS)) {
        expect(text, `${key}/${p}`).toContain(`.app-bg[data-bg-pattern="${p}"]`);
      }
      for (const g of Object.keys(BG_GRADIENTS)) {
        expect(text, `${key}/${g}`).toContain(`.app-bg[data-bg-gradient="${g}"]`);
      }
    }
  });

  it("'none' clears the layer rather than painting something faint", () => {
    const text = css();
    expect(text).toMatch(/\.app-bg\[data-bg-pattern="none"\]\s*{\s*--bg-pattern:\s*none;/);
    expect(text).toMatch(/\.app-bg\[data-bg-gradient="none"\]\s*{\s*--bg-gradient:\s*none;/);
  });

  it("patterns are painted in the theme's own ink, not one fixed colour", () => {
    // A pattern generator that ignored its theme would be invisible on half the
    // themes — a light hairline grid on a cream ground.
    const light = css("light");
    const dark = css("golden_hour");
    const grab = (t) => t.match(/\.app-bg\[data-bg-pattern="grid"\]\s*{([^}]+)}/)[1];
    expect(grab(light)).not.toBe(grab(dark));
  });

  it("no double-encoded fragment references", () => {
    // url(%23n) inside a tile becomes %2523 after encodeURIComponent and the
    // filter reference dies silently — the layer just renders empty.
    for (const key of Object.keys(THEMES)) {
      expect(css(key), key).not.toContain("%2523");
    }
  });
});

describe(".app-bg layer composition", () => {
  it("composes through custom properties so an attribute can swap one layer", () => {
    const rule = appBgRule(css());
    expect(decl(rule, "background-image")).toContain("var(--bg-pattern)");
    expect(decl(rule, "background-image")).toContain("var(--bg-gradient)");
  });

  it("keeps an uploaded photo ON TOP of the chosen backdrop", () => {
    const rule = appBgRule(css("golden_hour", "file:///tmp/shop.jpg"));
    const img = decl(rule, "background-image");
    expect(img).toContain("shop.jpg");
    expect(img.indexOf("shop.jpg")).toBeLessThan(img.indexOf("var(--bg-pattern)"));
  });

  it("drops the photo layer entirely when there is no photo", () => {
    const img = decl(appBgRule(css()), "background-image");
    expect(splitLayers(img)).toHaveLength(2);
    expect(img).not.toContain("url('')");
  });

  it("size/position/repeat stay the same length as the image list", () => {
    // These are parallel lists. One missing entry and CSS repeats from the
    // start, so the pattern inherits `cover` and stretches into a smear.
    for (const bgImage of ["", "file:///tmp/shop.jpg"]) {
      const rule = appBgRule(css("golden_hour", bgImage));
      const n = splitLayers(decl(rule, "background-image")).length;
      for (const prop of ["background-size", "background-position", "background-repeat", "background-attachment"]) {
        expect(splitLayers(decl(rule, prop)), `${prop} @ ${n} layers`).toHaveLength(n);
      }
    }
  });
});

describe("DisplayDock backdrop pickers", () => {
  const base = { themes: THEMES, currentTheme: "golden_hour", onPickTheme: () => {} };

  // The dock is a collapsed corner button; the panel only exists once opened.
  const openDock = async (props) => {
    const { default: userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();
    render(<DisplayDock {...base} {...props} />);
    await user.click(screen.getByRole("button", { name: /display settings/i }));
    return user;
  };

  it("reports the current choice on its own axis only", async () => {
    await openDock({ bgPattern: "dots", bgGradient: "mesh" });
    const checked = (label) =>
      screen.getAllByRole("radio", { checked: true })
        .filter((b) => b.closest(`[aria-label="${label}"]`))
        .map((b) => b.textContent.trim());
    expect(checked("Background pattern")).toEqual(["Dots"]);
    expect(checked("Background gradient")).toEqual(["Mesh"]);
  });

  it("each axis calls its OWN handler", async () => {
    // Regression: the gradient button was guarded on `onPickPattern` while
    // calling onPickGradient — so gradients were dead whenever only the
    // gradient handler was supplied, and threw when only the pattern one was.
    const onPickPattern = vi.fn();
    const onPickGradient = vi.fn();
    const user = await openDock({ bgPattern: "none", bgGradient: "none", onPickPattern, onPickGradient });

    const click = (label, text) =>
      user.click(screen.getAllByRole("radio").find(
        (b) => b.closest(`[aria-label="${label}"]`) && b.textContent.trim() === text));

    await click("Background gradient", "Mesh");
    expect(onPickGradient).toHaveBeenCalledWith("mesh");
    expect(onPickPattern).not.toHaveBeenCalled();

    await click("Background pattern", "Dots");
    expect(onPickPattern).toHaveBeenCalledWith("dots");
    expect(onPickGradient).toHaveBeenCalledTimes(1);
  });

  it("works when only one axis has a handler", async () => {
    // The guard and the call have to name the SAME handler. With both props
    // supplied a crossed guard still looks fine, so each axis is exercised
    // alone — which is also the real shape of a caller that only wires one.
    const onPickGradient = vi.fn();
    let user = await openDock({ onPickGradient });
    await user.click(screen.getAllByRole("radio").find(
      (b) => b.closest('[aria-label="Background gradient"]') && b.textContent.trim() === "Mesh"));
    expect(onPickGradient).toHaveBeenCalledWith("mesh");

    cleanup();
    const onPickPattern = vi.fn();
    user = await openDock({ onPickPattern });
    await user.click(screen.getAllByRole("radio").find(
      (b) => b.closest('[aria-label="Background pattern"]') && b.textContent.trim() === "Dots"));
    expect(onPickPattern).toHaveBeenCalledWith("dots");
  });

  it("renders, and is clickable, on a caller that passes neither handler", async () => {
    const user = await openDock({});
    const dots = screen.getAllByRole("radio").find(
      (b) => b.closest('[aria-label="Background pattern"]') && b.textContent.trim() === "Dots");
    await expect(user.click(dots)).resolves.not.toThrow();
  });
});
