// ── Pointer-reactive scene ────────────────────────────────────────────────────
// Publishes the pointer's position on one element as CSS custom properties, so
// the farm scene can lean, tilt and light up as the mouse moves across it.
//
// Why custom properties and not React state: this fires on every pointer move.
// Putting that in state would re-render the login page — and the field under
// it, 48 stalks of SVG — on every mouse event. Writing four CSS variables on a
// single element instead keeps React out of the loop entirely; the compositor
// does the rest, because everything that reads them animates transform or
// opacity and nothing else.
//
// Three things it refuses to run for, because the effect is decoration and
// none of them want it:
//   • prefers-reduced-motion — pointer-driven movement is still movement.
//   • a coarse pointer (touch) — there is no hover, and the "last touched"
//     position would stick the scene in a lean until you touched again.
//   • a page with no element yet (first render).

import { useEffect } from "react";

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const hasFinePointer = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(pointer: fine)").matches;

/**
 * @param {React.RefObject<HTMLElement>} ref  the scene's outermost element
 * @param {{ ripples?: boolean }} [opts]      spawn a seed burst on click
 */
export function usePointerScene(ref, { ripples = true } = {}) {
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || !hasFinePointer()) return undefined;

    // Marks the element as pointer-driven. The CSS keys every interactive rule
    // off this, so a machine that opts out above gets the plain scene rather
    // than one frozen mid-lean.
    el.dataset.pointer = "on";

    let frame = 0;
    // Gating on a flag rather than on the rAF handle, deliberately. Gating on
    // the handle is the obvious version and is subtly wrong: the callback
    // clears it, but the assignment `frame = requestAnimationFrame(...)` runs
    // AFTER the callback whenever the callback is synchronous, so the handle
    // is left non-zero and every later move is dropped. Setting the flag
    // before scheduling is correct either way round.
    let pending = false;
    let clientX = 0;
    let clientY = 0;
    let lastX = null;
    let lastY = null;
    let gust = 0;
    let calmTimer = 0;
    const timers = new Set();

    // Coalesced to one write per frame: a mouse can report far more moves than
    // the display can show, and every extra write is a wasted style
    // invalidation.
    const apply = () => {
      pending = false;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      // -1 .. 1, measured from the centre of the scene.
      const mx = ((clientX - r.left) / r.width) * 2 - 1;
      const my = ((clientY - r.top) / r.height) * 2 - 1;
      el.style.setProperty("--farm-mx", mx.toFixed(3));
      el.style.setProperty("--farm-my", my.toFixed(3));
      el.style.setProperty("--farm-px", `${(clientX - r.left).toFixed(1)}px`);
      el.style.setProperty("--farm-py", `${(clientY - r.top).toFixed(1)}px`);

      // ── Gust ──
      // How FAST the pointer is moving, 0..1, not where it is. A flick across
      // the window raises it; it falls back on its own. The field, the leaves
      // and the turbines all read it, which is what makes a quick sweep feel
      // like wind rather than like a slider being dragged.
      if (lastX !== null) {
        const speed = Math.hypot(clientX - lastX, clientY - lastY);
        // 60px between frames is already a brisk flick; past that it saturates.
        gust = Math.max(gust * 0.82, Math.min(1, speed / 60));
        el.style.setProperty("--farm-gust", gust.toFixed(3));
      }
      lastX = clientX;
      lastY = clientY;

      // Movement stops producing frames the moment the pointer stops, so the
      // decay above stops with it. This walks the gust back down to calm.
      clearTimeout(calmTimer);
      calmTimer = setTimeout(function settle() {
        gust *= 0.7;
        el.style.setProperty("--farm-gust", gust.toFixed(3));
        if (gust > 0.01) {
          calmTimer = setTimeout(settle, 90);
          timers.add(calmTimer);
        }
      }, 90);
      timers.add(calmTimer);
    };

    const onMove = (e) => {
      clientX = e.clientX;
      clientY = e.clientY;
      if (pending) return;
      pending = true;
      frame = requestAnimationFrame(apply);
    };

    // Settle back to centre when the pointer leaves, so the scene does not
    // stay leaning at whatever angle it was abandoned at.
    const onLeave = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      pending = false;
      el.style.setProperty("--farm-mx", "0");
      el.style.setProperty("--farm-my", "0");
      el.style.setProperty("--farm-gust", "0");
      gust = 0;
      lastX = null;
      lastY = null;
      clearTimeout(calmTimer);
    };

    /** A seed burst where you clicked. Built and removed imperatively so a
     *  click never re-renders the field. */
    const onDown = (e) => {
      if (!ripples) return;
      const r = el.getBoundingClientRect();
      const burst = document.createElement("span");
      burst.className = "farm-burst";
      burst.style.left = `${e.clientX - r.left}px`;
      burst.style.top = `${e.clientY - r.top}px`;
      for (let i = 0; i < 6; i++) {
        const seed = document.createElement("i");
        // Fixed angles rather than random: a burst that is a different shape
        // every click reads as noise, and this one has to stay out of the way.
        seed.style.setProperty("--a", `${i * 60 + 15}deg`);
        burst.appendChild(seed);
      }
      // A sprout pushes up from the same point and withers away. Clicking a
      // field and getting something to grow is the whole joke.
      const sprout = document.createElement("b");
      sprout.className = "farm-sprout";
      burst.appendChild(sprout);

      el.appendChild(burst);
      // animationend is not guaranteed on a window that stops compositing
      // mid-animation, and an orphaned node per click would accumulate — so
      // the timer is the actual guarantee, exactly as with the boot splash.
      const drop = () => { burst.remove(); clearTimeout(t); timers.delete(t); };
      burst.addEventListener("animationend", drop, { once: true });
      const t = setTimeout(drop, 1200);
      timers.add(t);
    };

    // rAF does not run while the document is hidden. A frame queued just
    // before the window was occluded may therefore never arrive, which leaves
    // `pending` stuck true — and a stuck gate means every later pointer move
    // is swallowed, so the scene is frozen for the rest of the session. Coming
    // back to the window reopens the gate. (Found by measuring a live window
    // that had gone quiet: position still updating from one stale frame,
    // gust never set at all.)
    const onVisibility = () => {
      if (document.visibilityState === "visible") pending = false;
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onLeave);

    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onLeave);
      if (frame) cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
      // The element outlives the effect on a fast refresh; leave it clean.
      el.querySelectorAll(".farm-burst").forEach((n) => n.remove());
      delete el.dataset.pointer;
    };
  }, [ref, ripples]);
}

export default usePointerScene;
