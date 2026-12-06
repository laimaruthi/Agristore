// ── Reveal on scroll ──────────────────────────────────────────────────────────
// Marks an element as "seen" the first time it comes into view, so a section
// animates in as you reach it rather than all of them firing at once while
// most are still below the fold.
//
// Once seen, always seen: re-animating a panel every time it scrolls back past
// is the thing that makes scroll animation obnoxious.
//
// It degrades to "visible" rather than "hidden" in every failure case — no
// IntersectionObserver, reduced motion, an element that never intersects. A
// reveal that fails closed HIDES CONTENT, which is far worse than one that
// fails open and simply shows it.

import { useEffect, useRef, useState } from "react";

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * @param {{failOpenMs?: number|null}} [opts]
 *   How long to wait before giving up on the observer and revealing anyway.
 *
 *   The default (1200ms) suits a section reveal, where "not yet seen" means
 *   INVISIBLE and failing closed would hide content outright.
 *
 *   Pass `null` when "not yet seen" means something other than hidden — a
 *   count-up holds at zero until it is revealed, and a timer that fires
 *   regardless of scrolling defeats the whole point: every figure below the
 *   fold counts itself up, unwatched, 1.2 seconds after load. With the timer
 *   off, an available IntersectionObserver is trusted to fire when the
 *   element is actually scrolled to; if there is no observer at all, the
 *   initial state below still reveals immediately.
 */
export function useReveal({ failOpenMs = 1200 } = {}) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(() =>
    prefersReducedMotion() || typeof IntersectionObserver === "undefined");

  useEffect(() => {
    if (seen) return undefined;
    const el = ref.current;
    if (!el) return undefined;

    const io = new IntersectionObserver(
      (entries) => { if (entries.some((e) => e.isIntersecting)) setSeen(true); },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.04 }
    );
    io.observe(el);

    const failOpen = failOpenMs == null ? null : setTimeout(() => setSeen(true), failOpenMs);
    return () => { io.disconnect(); if (failOpen) clearTimeout(failOpen); };
  }, [seen, failOpenMs]);

  return [ref, seen];
}

export default useReveal;
