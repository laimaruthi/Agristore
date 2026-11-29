// ── Text Size Control (A- / A+) ───────────────────────────────────────────────
// Scales the whole interface by changing the root font-size — see
// hooks/useFontScale.js for why that one value is enough on its own.
//
// Lives in Store Settings rather than the header: it is a set-once
// accessibility preference, not something reached for mid-sale, and the header
// is better spent on the things that are (search, quick create, alerts).

import { useFontScale, MIN_SCALE, MAX_SCALE } from "../hooks/useFontScale";

export default function FontSizeControl() {
  const { percent, scale, inc, dec, reset, canIncrease, canDecrease } = useFontScale();

  const btn =
    "w-11 h-11 rounded-xl border t-border t-secondary font-bold leading-none " +
    "flex items-center justify-center hover:opacity-80 disabled:opacity-35 " +
    "disabled:cursor-not-allowed transition-all";

  return (
    <div className="flex items-center justify-between gap-4 flex-wrap" role="group" aria-label="Text size">
      <div className="flex items-center gap-2">
        <button type="button" onClick={dec} disabled={!canDecrease} className={btn}
          aria-label="Decrease text size" title="Decrease text size">
          <span className="text-sm" aria-hidden="true">A</span>
          <span className="text-[10px]" aria-hidden="true">−</span>
        </button>

        <div className="w-20 text-center">
          <div className="text-lg font-bold t-primary tabular">{percent}%</div>
          {/* The only affordance that gets you back to the default in one go. */}
          <button type="button" onClick={reset} disabled={scale === 1}
            className="text-[11px] t-muted underline underline-offset-2 hover:opacity-80 disabled:opacity-35 disabled:no-underline transition-all">
            Reset
          </button>
        </div>

        <button type="button" onClick={inc} disabled={!canIncrease} className={btn}
          aria-label="Increase text size" title="Increase text size">
          <span className="text-sm" aria-hidden="true">A</span>
          <span className="text-[10px]" aria-hidden="true">+</span>
        </button>
      </div>

      <p className="text-xs t-muted flex-1 min-w-[14rem]">
        Scales every page, not just this one. Range {Math.round(MIN_SCALE * 100)}%–{Math.round(MAX_SCALE * 100)}%.
      </p>

      {/* Announced only when the value actually changes. */}
      <span className="sr-only" aria-live="polite">Text size {percent}%</span>
    </div>
  );
}
