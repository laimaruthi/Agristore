// ── Text Size Control (A- / A+) ───────────────────────────────────────────────
// Scales the whole interface by changing the root font-size — see
// hooks/useFontScale.js for why that one value is enough on its own.
//
// Lives in the bottom-left display dock (components/DisplayDock.jsx) rather
// than in Store Settings, where only a manager could reach it: the person most
// likely to want bigger text is the one standing at the counter all day, and
// they cannot open Store Settings at all.
//
// This is the only implementation. The dock had a second copy of the same
// buttons for a while, which is precisely how two controls for one setting
// start disagreeing about what the setting is.

import { useFontScale, MIN_SCALE, MAX_SCALE } from "../hooks/useFontScale";

export default function FontSizeControl() {
  const { percent, scale, inc, dec, reset, canIncrease, canDecrease } = useFontScale();

  const btn =
    "w-10 h-10 rounded-xl border t-border t-secondary font-bold leading-none " +
    "flex items-center justify-center transition-all duration-150 " +
    "hover:opacity-80 active:scale-90 disabled:opacity-35 disabled:cursor-not-allowed";

  return (
    <>
      <div className="flex items-center gap-2" role="group" aria-label="Text size">
        <button type="button" onClick={dec} disabled={!canDecrease} className={btn}
          aria-label="Decrease text size" title="Decrease text size">
          <span className="text-sm" aria-hidden="true">A</span>
          <span className="text-[10px]" aria-hidden="true">−</span>
        </button>

        <div className="flex-1 text-center">
          <div className="text-lg font-bold t-primary tabular">{percent}%</div>
          {/* The only affordance that gets you back to the default in one go. */}
          <button type="button" onClick={reset} disabled={scale === 1}
            className="text-[11px] t-muted underline underline-offset-2 hover:opacity-80
                       disabled:opacity-35 disabled:no-underline transition-all">
            Reset
          </button>
        </div>

        <button type="button" onClick={inc} disabled={!canIncrease} className={btn}
          aria-label="Increase text size" title="Increase text size">
          <span className="text-sm" aria-hidden="true">A</span>
          <span className="text-[10px]" aria-hidden="true">+</span>
        </button>
      </div>

      <p className="text-[11px] t-muted mt-2">
        Scales every page, not just this one. Range {Math.round(MIN_SCALE * 100)}%–{Math.round(MAX_SCALE * 100)}%.
      </p>

      {/* Announced only when the value actually changes. */}
      <span className="sr-only" aria-live="polite">Text size {percent}%</span>
    </>
  );
}
