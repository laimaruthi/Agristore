// ── Count-up ──────────────────────────────────────────────────────────────────
// Rolls a number up to its value instead of snapping to it. Used by the
// dashboard KPI tiles, where the figure IS the content — watching it arrive is
// what makes the number feel like a measurement rather than a label.
//
// Two things it is careful about, both learned the hard way in this app:
//
//  • requestAnimationFrame does not run while the window is hidden. A count
//    started just before the user switched away would freeze part-way and
//    display a WRONG NUMBER — far worse than no animation at all. A timer
//    always snaps to the true value, whatever the frames did.
//  • prefers-reduced-motion gets the final value immediately. A number
//    counting itself up is motion like any other.

import { useState, useEffect, useRef } from "react";

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Decelerating: fast at the start, easing into the final value.
const easeOut = (t) => 1 - (1 - t) ** 3;

/**
 * @param {number} value              the figure to land on
 * @param {{duration?: number, decimals?: number}} [opts]
 * @returns {number} the value to render this frame
 */
export function useCountUp(value, { duration = 850, decimals = 0 } = {}) {
  const target = Number.isFinite(value) ? value : 0;
  // The FIRST count runs from zero — that is the one people actually watch,
  // as the dashboard opens. Every count after it runs from the previous
  // figure, so a tile ticking 41 -> 42 nudges rather than racing up from zero
  // again. (Seeding this with `target` instead meant the opening count never
  // ran at all: from === target on the first pass, so there was nothing to
  // animate and the figures simply appeared.)
  //
  // Both are seeded through a lazy initialiser so reduced motion starts on the
  // real figure rather than showing a frame of 0 first.
  const startAt = () => (prefersReducedMotion() ? target : 0);
  const [display, setDisplay] = useState(startAt);
  const fromRef = useRef(undefined);
  if (fromRef.current === undefined) fromRef.current = startAt();

  useEffect(() => {
    if (prefersReducedMotion() || duration <= 0) {
      fromRef.current = target;
      setDisplay(target);
      return undefined;
    }

    const from = fromRef.current;
    if (from === target) return undefined;

    const start = performance.now();
    let frame = 0;
    const round = (n) => (decimals ? Number(n.toFixed(decimals)) : Math.round(n));

    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      setDisplay(round(from + (target - from) * easeOut(t)));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);

    // The guarantee. If the frames never arrive — hidden window, occluded
    // window, a tab in the background — this still lands on the real figure.
    const settle = setTimeout(() => {
      cancelAnimationFrame(frame);
      setDisplay(target);
    }, duration + 120);

    fromRef.current = target;
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
    };
  }, [target, duration, decimals]);

  return display;
}

export default useCountUp;
