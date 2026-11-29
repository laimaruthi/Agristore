// ── Dismissable popover ───────────────────────────────────────────────────────
// The header now carries four independent popovers (quick create, alerts,
// account, search results). They all need the same behaviour — close on
// Escape, close on a click elsewhere, return focus to the trigger — and
// getting any one of them subtly wrong is how a menu ends up trapping focus.
// One implementation, used by all of them.

import { useState, useRef, useEffect, useCallback } from "react";

export function useDismissable({ onClose } = {}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);     // wrapper: trigger + panel
  const triggerRef = useRef(null);

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
    onClose?.();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    // pointerdown, not click: the popover should be gone before whatever is
    // underneath reacts to the same gesture.
    const onPointerDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); close(); }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close]);

  return { open, setOpen, close, rootRef, triggerRef, toggle: () => setOpen((v) => !v) };
}

/** Up/Down cycling over whatever a container exposes as menu items. */
export function menuArrowKeys(containerRef, selector = '[role="menuitem"],[role="option"]') {
  return (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = [...(containerRef.current?.querySelectorAll(selector) || [])];
    if (items.length === 0) return;
    e.preventDefault();
    const i = items.indexOf(document.activeElement);
    const next = e.key === "ArrowDown"
      ? items[(i + 1) % items.length]
      : items[(i - 1 + items.length) % items.length];
    next?.focus();
  };
}
