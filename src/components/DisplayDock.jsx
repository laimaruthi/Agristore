// ── Display dock: theme + text size, bottom-left, for everyone ────────────────
// Both of these were buried in Store Settings, which only a manager can open.
// So a staff member on the counter PC could not pick a readable text size or a
// theme that suited the light in the shop — the two settings most likely to be
// wanted by the person who is NOT the manager were the two they could not
// reach.
//
// They now live in a dock pinned to the bottom-left corner, available on every
// page to every signed-in user. Bottom-LEFT specifically: toasts, the update
// card and the sync indicator all occupy the bottom-right, and the header is
// already full. The corner is also out of the way of the tables and totals
// rows people actually work in.
//
// Note the two settings persist differently, and the panel says so: the theme
// is part of the store record and is shared by everyone on this install, while
// text size is per-device (localStorage), so the counter PC and the office
// laptop can each have their own.

import { useRef } from "react";
import { Icon } from "./Icon";
import { useDismissable } from "../hooks/useDismissable";
import DisplayControls from "./DisplayControls";

export default function DisplayDock({
  themes, currentTheme, onPickTheme,
  bgPattern = "none", bgGradient = "none", onPickPattern, onPickGradient,
  btnStyle = "solid", onPickBtnStyle,
  accentMode = "normal", onPickAccentMode,
}) {
  const { open, toggle, rootRef, triggerRef } = useDismissable();
  const panelRef = useRef(null);

  return (
    <div
      ref={rootRef}
      className="fixed left-4 bottom-4 z-[9998] no-print"
    >
      {/* Capped against the viewport rather than with .scroll-rows, which fixes
          a panel at 15rem — about half the theme grid. This one still fits on
          a short screen, and scrolls if it has to. */}
      {open && (
        <div
          ref={panelRef}
          className="absolute left-0 bottom-14 w-[19rem] max-h-[70vh] overflow-y-auto
                     rounded-2xl border t-border modal-bg shadow-2xl p-4 anim-rise"
          role="dialog"
          aria-label="Display settings"
        >
          <DisplayControls
            themes={themes}
            currentTheme={currentTheme}
            onPickTheme={onPickTheme}
            bgPattern={bgPattern}
            bgGradient={bgGradient}
            onPickPattern={onPickPattern}
            onPickGradient={onPickGradient}
            btnStyle={btnStyle}
            onPickBtnStyle={onPickBtnStyle}
            accentMode={accentMode}
            onPickAccentMode={onPickAccentMode}
          />
        </div>
      )}

      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        className="w-11 h-11 rounded-full border t-border modal-bg shadow-lg t-secondary
                   flex items-center justify-center transition-all duration-200
                   hover:opacity-90 hover:scale-105 active:scale-95"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={open ? "Close display settings" : "Display settings: theme and text size"}
        title="Theme & text size"
      >
        {/* One control, two states: the palette turns into a close mark, which
            is why it rotates rather than cross-fading. */}
        <span
          className="inline-flex transition-transform duration-300"
          style={{ transform: open ? "rotate(135deg)" : "none" }}
        >
          <Icon name={open ? "close" : "palette"} size={19} />
        </span>
      </button>
    </div>
  );
}
