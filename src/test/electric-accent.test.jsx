// ── Electric ──────────────────────────────────────────────────────────────────
// A switch over whatever theme is on, not a theme of its own. Two things have
// to hold at once and they pull against each other: the accent must actually
// get louder (otherwise the switch does nothing), and it must still be
// readable on the card it is printed on (otherwise the switch makes figures
// unreadable). theme-contrast.test.js runs the full stylesheet check on all
// thirty variants; this file pins the transform itself.

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { THEMES, ACCENT_MODES, electrify } from "../utils/theme";
import DisplayDock from "../components/DisplayDock";

// Taken at import, BEFORE any test has had the chance to call electrify.
// Snapshotting inside the test is useless: an earlier test in this file
// already ran electrify over every theme, so a mutating implementation would
// have done its damage and the comparison would be electric-against-electric.
const PRISTINE = JSON.stringify(THEMES);

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const sat = (hex) => {
  const [r, g, b] = rgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return 0;
  const l = (max + min) / 2;
  return l > 0.5 ? d / (2 - max - min) : d / (max + min);
};
const lum = ([r, g, b]) => {
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const ground = (t) => {
  const m = String(t.cardBg).match(/rgba?\(([^)]+)\)/);
  const page = rgb(t.bg);
  if (!m) return rgb(t.cardBg);
  const p = m[1].split(",").map(Number);
  const a = p[3] ?? 1;
  return [0, 1, 2].map((i) => a * p[i] + (1 - a) * page[i]);
};

describe("the electric transform", () => {
  it("is offered as a mode, with normal as the default first entry", () => {
    expect(Object.keys(ACCENT_MODES)).toEqual(["normal", "electric"]);
  });

  it("actually turns the accent up, on every theme", () => {
    // Without this the whole feature can be a no-op and every contrast test
    // still passes, because an unchanged theme trivially clears its own bar.
    for (const [key, t] of Object.entries(THEMES)) {
      const e = electrify(t);
      expect(sat(e.accentFrom), `${key} accentFrom saturation`).toBeGreaterThan(sat(t.accentFrom) - 0.001);
      expect(sat(e.accentFrom), `${key} accentFrom is louder`).toBeGreaterThanOrEqual(0.8);
    }
  });

  it("leaves the ground, the surfaces and the text alone", () => {
    // Electric is an accent switch. If it moved the body text or the page
    // colour it would be a second theme, and every readability guarantee
    // would have to be re-established for it.
    for (const [key, t] of Object.entries(THEMES)) {
      const e = electrify(t);
      for (const k of ["bg", "cardBg", "dropBg", "textPrimary", "textSecondary", "textMuted", "isDark", "name"]) {
        expect(e[k], `${key}.${k}`).toBe(t[k]);
      }
    }
  });

  it("keeps the louder accent readable on its own card", () => {
    for (const [key, t] of Object.entries(THEMES)) {
      const e = electrify(t);
      const g = ground(t);
      expect(contrast(rgb(e.accentFrom), g), `${key} electric accent on card`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("does not mutate the themes it was handed", () => {
    // THEMES is a shared module-level object; mutating it would electrify the
    // app permanently and survive switching the toggle back off.
    electrify(THEMES.dark_green);
    expect(JSON.parse(JSON.stringify(THEMES))).toEqual(JSON.parse(PRISTINE));
  });
});

describe("DisplayDock accent control", () => {
  const base = { themes: THEMES, currentTheme: "dark_green", onPickTheme: () => {} };
  const openDock = async (props) => {
    const { default: userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();
    render(<DisplayDock {...base} {...props} />);
    await user.click(screen.getByRole("button", { name: /display settings/i }));
    return user;
  };
  const modeBtn = (text) => screen.getAllByRole("radio").find(
    (b) => b.closest('[aria-label="Accent mode"]') && b.textContent.trim().includes(text));

  it("is its own control, separate from the theme list", async () => {
    await openDock({ accentMode: "normal" });
    expect(screen.getByRole("radiogroup", { name: "Accent mode" })).toBeInTheDocument();
    // and it did not become a theme swatch
    const themeLabels = screen.getAllByRole("radio")
      .filter((b) => b.closest('[aria-label="Theme"]'))
      .map((b) => b.textContent);
    expect(themeLabels.some((l) => /Electric/i.test(l))).toBe(false);
  });

  it("switches on and reports the choice", async () => {
    const onPickAccentMode = vi.fn();
    const user = await openDock({ accentMode: "normal", onPickAccentMode });
    expect(modeBtn("Normal").getAttribute("aria-checked")).toBe("true");
    await user.click(modeBtn("Electric"));
    expect(onPickAccentMode).toHaveBeenCalledWith("electric");
  });

  it("defaults to normal for a store that has never chosen", async () => {
    await openDock({});
    expect(modeBtn("Normal").getAttribute("aria-checked")).toBe("true");
  });
});
