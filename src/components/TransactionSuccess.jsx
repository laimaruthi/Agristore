// ── Transaction completed ─────────────────────────────────────────────────────
// The beat after a money transaction lands: an invoice raised, a purchase
// recorded, a payment taken.
//
// WHAT BELONGS HERE, and what does not. This is a full-screen two-second
// moment, so it is reserved for the three events that move money and leave a
// document someone may have to quote later. Everything else in the app that
// succeeds — an item added, a customer added, stock adjusted, twenty rows
// imported — stays on the toast, which grew its own drawn tick for the
// purpose. The reason is not consistency, it is arithmetic: adding twenty
// items with a two-second overlay on each costs forty seconds of standing
// still, and a celebration that fires constantly stops reading as one.
//
// It is an OVERLAY, not a dialog, and that distinction drives the whole
// design: nothing here needs a decision, so it must never block the counter.
// It takes no focus, traps nothing, and leaves on its own after a moment or on
// any key or click. The invoice is already saved before this appears — this
// cannot fail in a way that loses work.

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/**
 * @param {string} title     what happened — "Invoice created", "Payment received"
 * @param {string} headline  the thing to quote later: a document id, or the amount
 * @param {string} [sub]     who it was with
 * @param {string} [amount]  the figure, when the headline is not already it
 */
export default function TransactionSuccess({ title, headline, sub, amount, onDone, duration = 2000 }) {
  // Keep the newest callback without re-running the timer, so a parent
  // re-render mid-animation cannot cut the celebration short or double it up.
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const finish = () => doneRef.current?.();
    const t = setTimeout(finish, duration);

    // Any key or pointer dismisses it. The next sale is already being rung up;
    // nobody should have to wait for an animation to finish.
    const skip = () => { clearTimeout(t); finish(); };
    window.addEventListener("keydown", skip, { once: true });
    window.addEventListener("pointerdown", skip, { once: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", skip);
      window.removeEventListener("pointerdown", skip);
    };
  }, [duration]);

  // Portalled into <body> for the same reason the Modal is: this is
  // position:fixed, and any transform/filter on an ancestor would re-anchor it
  // to that ancestor instead of the viewport.
  return createPortal(
    // aria-live rather than role="dialog": this announces itself and goes.
    // A dialog role would promise an interaction that is not here, and would
    // oblige us to take focus — which, at a counter, means the next barcode
    // scan goes into nothing.
    <div className="inv-done" role="status" aria-live="polite">
      <div className="inv-done-card">
        <svg viewBox="0 0 64 64" className="inv-done-mark" aria-hidden="true">
          {/* Two rings leaving the tick, like a stamp coming down. */}
          <circle className="inv-done-ripple" cx="32" cy="32" r="28" />
          <circle className="inv-done-ripple inv-done-ripple-2" cx="32" cy="32" r="28" />
          <circle className="inv-done-disc" cx="32" cy="32" r="26" />
          {/* The tick DRAWS — stroke-dashoffset to zero — so the moment reads
              as the app completing something rather than as a picture
              appearing. */}
          <path className="inv-done-tick" d="M19 33.5 L28 42.5 L45 24" />
        </svg>

        <div className="inv-done-text">
          <div className="inv-done-title">{title}</div>
          <div className="inv-done-id">{headline}</div>
          {sub && <div className="inv-done-sub">{sub}</div>}
          {amount && <div className="inv-done-amount">{amount}</div>}
        </div>
      </div>
    </div>,
    document.body
  );
}
