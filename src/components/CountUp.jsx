// ── CountUp ───────────────────────────────────────────────────────────────────
// A figure that rolls up to its value when it first comes into view, and only
// then.
//
// Two separate "only once" guarantees, because they cover different mistakes:
//
//  • useReveal holds the start until the number is actually ON SCREEN. Without
//    it, a tile below the fold finishes counting while you are still looking
//    at the top of the page — the animation happens, nobody sees it, and the
//    figure is simply there by the time you scroll down.
//  • useReveal is also once-only by design, so scrolling back up and down
//    again does not re-run it. A number that re-counts every time it passes
//    the viewport reads as data changing, which is alarming on a page about
//    money.
//
// After the first run the figure still animates when the DATA changes — that
// is a real event worth showing — it just counts from the previous value
// rather than from zero.

import { useState, useEffect } from "react";
import { useReveal } from "../hooks/useReveal";
import { useCountUp } from "../hooks/useCountUp";

// How long to wait for the observer before deciding it is never going to
// report. Comfortably longer than the frame or two a real reveal takes.
const OBSERVER_DEADLINE_MS = 1500;

/**
 * @param {number} value            the figure to land on
 * @param {(n:number)=>string} [format]  how to render it (currency, etc.)
 * @param {string} [className]
 */
export default function CountUp({ value, format, className = "", ...rest }) {
  // No fail-open timer inside useReveal: for a FIGURE, "not yet seen" means
  // showing zero, and a timer there would count every number below the fold
  // to itself, unwatched, a second after load.
  const [ref, seen] = useReveal({ failOpenMs: null });

  // ...but the observer is not guaranteed to report at all. A window that is
  // not being composited — behind another window, minimised, occluded — stops
  // producing frames, and IntersectionObserver stops firing with them. That
  // was measured in this app: a fresh observer on a fully visible element
  // never fired. With the figure held at zero until a reveal that never
  // comes, the tile displays ₹0.00 for a real balance, which is a WRONG
  // NUMBER rather than a missing animation.
  //
  // So there is a deadline. When it passes, the true value is shown
  // immediately and WITHOUT animating: the point of the animation is that
  // somebody is watching it arrive, and nobody is.
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    if (seen || gaveUp) return undefined;
    const t = setTimeout(() => setGaveUp(true), OBSERVER_DEADLINE_MS);
    return () => clearTimeout(t);
  }, [seen, gaveUp]);

  // `gaveUp` is checked FIRST so a late reveal — the window being brought
  // forward, compositing resuming — cannot send a figure that is already
  // correct back to zero to count up again.
  const animating = !gaveUp && seen;
  const counted = useCountUp(animating ? value : 0);
  const shown = animating ? counted : (gaveUp ? value : 0);

  return (
    <span ref={ref} className={className} {...rest}>
      {format ? format(shown) : shown.toLocaleString("en-IN")}
    </span>
  );
}
