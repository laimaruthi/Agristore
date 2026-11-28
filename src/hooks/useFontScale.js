// ── Font Scale ────────────────────────────────────────────────────────────────
// Every Tailwind size in this app is expressed in rem — text, padding, widths,
// gaps. That means the whole interface can be scaled by changing exactly one
// value: the root font-size. The A- / A+ control does nothing more than that,
// so nothing has to be re-laid-out by hand and no component needs to know the
// setting exists.
//
// Stored in localStorage rather than store_settings on purpose: this is a
// per-device accessibility preference (the counter PC and the back-office
// laptop want different things), and it must survive even when the database
// or sync is unavailable.

import { useState, useEffect, useCallback } from "react";

export const FONT_SCALE_KEY = "agristore_font_scale";

// 16px is the browser default and our 1.0. The ceiling is set by the narrowest
// screen the app supports (1024px min window width) — past ~1.4 the invoice
// table starts to clip.
export const BASE_FONT_PX = 16;
export const MIN_SCALE = 0.85;
export const MAX_SCALE = 1.4;
export const SCALE_STEP = 0.05;

const clamp = (n) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(n * 100) / 100));

export const readStoredScale = () => {
  try {
    const raw = localStorage.getItem(FONT_SCALE_KEY);
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? clamp(n) : 1;
  } catch {
    // Private mode / blocked storage — fall back to the default rather than
    // taking the app down over a preference.
    return 1;
  }
};

/**
 * Applies the scale to <html> and keeps it in localStorage.
 * Returns the current scale plus the handlers the toolbar needs.
 */
export function useFontScale() {
  const [scale, setScale] = useState(readStoredScale);

  useEffect(() => {
    document.documentElement.style.fontSize = `${BASE_FONT_PX * scale}px`;
    try {
      localStorage.setItem(FONT_SCALE_KEY, String(scale));
    } catch { /* preference simply won't persist; the UI still scales */ }
  }, [scale]);

  const inc = useCallback(() => setScale((s) => clamp(s + SCALE_STEP)), []);
  const dec = useCallback(() => setScale((s) => clamp(s - SCALE_STEP)), []);
  const reset = useCallback(() => setScale(1), []);

  return {
    scale,
    percent: Math.round(scale * 100),
    inc,
    dec,
    reset,
    canIncrease: scale < MAX_SCALE,
    canDecrease: scale > MIN_SCALE,
  };
}
