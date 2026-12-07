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
import { BG_PATTERNS, BG_GRADIENTS, BTN_STYLES, ACCENT_MODES } from "../utils/theme";
import { Icon } from "./Icon";
import { useDismissable } from "../hooks/useDismissable";
import FontSizeControl from "./FontSizeControl";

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
          {/* ── Text size ── */}
          <div className="mb-4">
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="text-sm font-bold t-primary">Text size</h3>
              <span className="text-[11px] t-muted">this computer only</span>
            </div>
            <FontSizeControl />
          </div>

          <div className="h-px t-border border-t my-3" role="separator" />

          {/* ── Backdrop ────────────────────────────────────────────────────
              Two axes rather than one list: a gradient is LIGHT and a pattern
              is STRUCTURE, and they combine. Offering the dozens of
              permutations as a single flat menu would hide that. */}
          <div>
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="text-sm font-bold t-primary">Background</h3>
              <span className="text-[11px] t-muted">light &amp; texture</span>
            </div>

            <p className="text-[11px] t-muted mb-1.5">Gradient</p>
            <div className="grid grid-cols-3 gap-1.5 mb-3" role="radiogroup" aria-label="Background gradient">
              {Object.entries(BG_GRADIENTS).map(([key, g]) => {
                const active = bgGradient === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onPickGradient && onPickGradient(key)}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-all
                                hover:scale-[1.04] active:scale-95
                                ${active ? "t-btn-grad text-white border-transparent shadow-md" : "t-border t-secondary"}`}
                  >
                    {g.name}
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] t-muted mb-1.5">Pattern</p>
            <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Background pattern">
              {Object.entries(BG_PATTERNS).map(([key, pt]) => {
                const active = bgPattern === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onPickPattern && onPickPattern(key)}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-all
                                hover:scale-[1.04] active:scale-95
                                ${active ? "t-btn-grad text-white border-transparent shadow-md" : "t-border t-secondary"}`}
                  >
                    {pt.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-px t-border border-t my-3" role="separator" />

          {/* ── Accent ──────────────────────────────────────────────────
              Sits on top of whichever theme is chosen, so Forest Green and
              Sepia each have an electric version rather than electric being
              one more blue in the list. */}
          <div className="mb-4">
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="text-sm font-bold t-primary">Accent</h3>
              <span className="text-[11px] t-muted">applies to any theme</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Accent mode">
              {Object.entries(ACCENT_MODES).map(([key, m]) => {
                const active = accentMode === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onPickAccentMode && onPickAccentMode(key)}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-all
                                hover:scale-[1.04] active:scale-95
                                ${active ? "t-btn-grad text-white border-transparent shadow-md" : "t-border t-secondary"}`}
                  >
                    {m.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ── Buttons ── */}
          <div>
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="text-sm font-bold t-primary">Buttons</h3>
            </div>
            <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Button style">
              {Object.entries(BTN_STYLES).map(([key, st]) => {
                const active = btnStyle === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onPickBtnStyle && onPickBtnStyle(key)}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-all
                                hover:scale-[1.04] active:scale-95
                                ${active ? "t-btn-grad text-white border-transparent shadow-md" : "t-border t-secondary"}`}
                  >
                    {st.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ── Theme ── */}
          <div>
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="text-sm font-bold t-primary">Theme</h3>
              <span className="text-[11px] t-muted">shared by this store</span>
            </div>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Theme">
              {Object.entries(themes).map(([key, th]) => {
                const active = currentTheme === key;
                // Each swatch is painted in its OWN theme's colours, not the
                // active one's — you are picking what the app will look like,
                // so the button has to show it.
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onPickTheme(key)}
                    className={`flex items-center gap-2 px-2 py-2 rounded-xl border text-left
                                transition-all duration-150 hover:scale-[1.03] active:scale-95
                                ${active ? "border-2" : "border opacity-85 hover:opacity-100"}`}
                    style={{
                      background: th.cardBg,
                      borderColor: active ? th.accentFrom : th.cardBorder,
                      boxShadow: active ? `0 0 0 3px ${th.focusRing}` : "none",
                    }}
                  >
                    <span
                      className="w-6 h-6 rounded-lg flex-shrink-0 shadow-sm"
                      style={{ background: `linear-gradient(135deg,${th.btnFrom},${th.btnTo})` }}
                      aria-hidden="true"
                    />
                    <span className="text-[11px] font-semibold truncate" style={{ color: th.textPrimary }}>
                      {th.name}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] t-muted mt-2">Applies immediately and is saved as you pick.</p>
          </div>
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
