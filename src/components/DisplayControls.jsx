// ── Display controls ─────────────────────────────────────────────────────────
// The same set of controls in two places, which is deliberate rather than
// duplicated: the bottom-left dock reaches them from any page and for any
// signed-in user, and Store Settings is where a manager looks for them by
// habit. Keeping one component means the two can never drift.
//
// It owns no state. Everything is passed in and reported back out, so the
// caller decides what persists where — the theme and backdrop go into the
// store record, text size stays on the device.

import { BG_PATTERNS, BG_GRADIENTS, BTN_STYLES, ACCENT_MODES } from "../utils/theme";
import FontSizeControl from "./FontSizeControl";

export default function DisplayControls({
  themes, currentTheme, onPickTheme,
  bgPattern = "none", bgGradient = "none", onPickPattern, onPickGradient,
  btnStyle = "solid", onPickBtnStyle,
  accentMode = "normal", onPickAccentMode,
  // The dock is a 19rem panel, so its sections stack. Store Settings gives
  // them a whole card, where stacking made it 1072px tall next to 200px
  // neighbours. Same controls, laid out two-up where there is room.
  dense = false,
  // Which sections to render. The dock shows everything in one narrow
  // column; Store Settings splits them across two cards, because a single
  // card holding all five ran to 975px beside 210px neighbours.
  sections = null,
}) {
  const has = (key) => !sections || sections.includes(key);
  const Wrap = "div";
  return (
    <Wrap className={dense ? "grid sm:grid-cols-2 gap-x-5 items-start" : "contents"}>
      {has("size") && (
        <>
      {/* ── Text size ── */}
      <div className="mb-4">
        <div className="flex items-baseline justify-between mb-2">
          <h3 className="text-sm font-bold t-primary">Text size</h3>
          <span className="text-[11px] t-muted">this computer only</span>
        </div>
        <FontSizeControl />
      </div>

      <div className="h-px t-border border-t my-3" role="separator" />
        </>
      )}

      {has("backdrop") && (
        <>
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
        </>
      )}

      {has("accent") && (
        <>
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
        </>
      )}

      {has("buttons") && (
        <>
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
        </>
      )}

      {has("theme") && (
        <>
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
        </>
      )}

    </Wrap>
  );
}
