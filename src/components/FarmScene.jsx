// ── Farm scene ────────────────────────────────────────────────────────────────
// The full-screen backdrop for the entry screens (sign in, licence
// activation). Those pages are a small card floating in a very large empty
// rectangle, and the app is an agricultural store, so the empty part is now a
// field: layered hills, a row of wheat that sways, slow clouds, a low sun and
// seed motes drifting on the breeze.
//
// Three rules it has to keep, because it sits underneath text people have to
// read and type into:
//
//  1. It is DECORATION. aria-hidden, pointer-events:none, and behind
//     everything (z-index 0 against the card's own stacking context). It can
//     never intercept a click or be announced.
//  2. It is THEMED, not green. Every colour is a --t-* token, so the scene
//     follows Ocean Blue or Light Fresh like the rest of the app instead of
//     pinning the entry screens to one palette. Opacities are kept low enough
//     that the card's contrast is unchanged — theme-contrast.test.js measures
//     text against the card surface, and this must not move it.
//  3. It is CHEAP. Pure CSS transform/opacity animation, no JS loop, no
//     per-frame work, nothing that keeps the renderer busy on a counter PC.
//
// Class names are all `farm-` prefixed. A generic name here would be reachable
// by Tailwind's own utilities — that is exactly how the boot splash's
// `class="ring"` picked up `.ring`'s blue box-shadow.

import { useRef } from 'react';
import { usePointerScene } from '../hooks/usePointerScene';

/** One wheat stalk: stem, a pair of blade leaves, and a grain ear. */
function WheatStalk({ height, delay, duration, sway }) {
  // Grains are drawn in pairs climbing the stem, alternating left and right,
  // which is what makes the silhouette read as wheat rather than as a twig.
  const grains = [0, 1, 2, 3, 4].flatMap((i) => {
    const y = 34 + i * 11;
    return [
      { cx: 18.5, cy: y, rot: -32 },
      { cx: 29.5, cy: y, rot: 32 },
    ];
  });

  return (
    <g
      className="farm-stalk"
      style={{ animationDelay: `${delay}s`, animationDuration: `${duration}s`, '--farm-sway': `${sway}deg` }}
    >
      {/* Everything is drawn in a 48-wide box standing on y=160, then scaled
          by the stalk's own height so one shape serves the whole row. */}
      <g transform={`translate(0 ${160 - height}) scale(1 ${height / 160})`}>
        <path d="M24 160 C24 120 22 80 24 30" className="farm-stem" />
        <path d="M24 108 C14 102 8 92 7 80 C17 83 23 94 24 104Z" className="farm-leaf" />
        <path d="M24 126 C34 120 40 110 41 98 C31 101 25 112 24 122Z" className="farm-leaf" />
        <path d="M24 30 C24 22 24 18 24 14" className="farm-stem" />
        {grains.map((g, i) => (
          <ellipse
            key={i}
            cx={g.cx}
            cy={g.cy}
            rx="4.6"
            ry="8.4"
            className="farm-grain"
            transform={`rotate(${g.rot} ${g.cx} ${g.cy})`}
          />
        ))}
        <ellipse cx="24" cy="22" rx="4.4" ry="9" className="farm-grain" />
      </g>
    </g>
  );
}

/** A gliding bird: two wings beating out of phase with each other. */
function Bird({ className, style }) {
  return (
    <svg className={`farm-bird ${className}`} style={style} viewBox="0 0 40 20" aria-hidden="true">
      <path className="farm-wing farm-wing-l" d="M20 11 C15 4 10 2 3 4" />
      <path className="farm-wing farm-wing-r" d="M20 11 C25 4 30 2 37 4" />
    </svg>
  );
}

/** A wind turbine on the skyline. The rotor is one group so three blades cost
 *  one animation rather than three. */
function Turbine({ className, style }) {
  return (
    <svg className={`farm-turbine ${className}`} style={style} viewBox="0 0 80 150" aria-hidden="true">
      <path className="farm-turbine-tower" d="M38 150 L36.5 42 L43.5 42 L42 150Z" />
      <g className="farm-rotor">
        {[0, 120, 240].map((a) => (
          <path key={a} className="farm-blade" transform={`rotate(${a} 40 40)`}
            d="M40 40 C41.6 30 42.4 16 40.8 3 C39.2 16 38.4 30 40 40Z" />
        ))}
        <circle className="farm-hub" cx="40" cy="40" r="3.4" />
      </g>
    </svg>
  );
}

/**
 * A butterfly on a wandering flight path, wings beating as it goes, and drawn
 * gently towards the pointer.
 *
 * Four wings rather than two: a single pair either side reads as a moth, and
 * the upper/lower split is most of what makes the silhouette legible at this
 * size. The antennae are the rest of it.
 */
function Butterfly({ className, style }) {
  return (
    <span className={`farm-butterfly ${className}`} style={style} aria-hidden="true">
      <svg viewBox="0 0 40 36">
        {/* Both sides fold towards the body together, which is the beat seen
            from above — one transform on the pair, not four. */}
        <g className="farm-bf-wings">
          <path className="farm-bf-wing farm-bf-up"  d="M20 14 C12 1.5 1.5 4 2.5 12 C3.5 19.5 13 20.5 20 14Z" />
          <path className="farm-bf-wing farm-bf-low" d="M20 16 C13 22 5.5 24 6.5 29 C7.5 33.5 16 31 20 22Z" />
          <path className="farm-bf-wing farm-bf-up"  d="M20 14 C28 1.5 38.5 4 37.5 12 C36.5 19.5 27 20.5 20 14Z" />
          <path className="farm-bf-wing farm-bf-low" d="M20 16 C27 22 34.5 24 33.5 29 C32.5 33.5 24 31 20 22Z" />
        </g>
        <path className="farm-bf-body" d="M20 8.5 C21.5 14 21.5 22 20 27.5 C18.5 22 18.5 14 20 8.5Z" />
        <path className="farm-bf-antenna" d="M19.4 9 C17.5 5 15.6 3.8 14.1 3.2" />
        <path className="farm-bf-antenna" d="M20.6 9 C22.5 5 24.4 3.8 25.9 3.2" />
      </svg>
    </span>
  );
}

// A fixed, hand-tuned row rather than Math.random(): a random row is a
// different picture on every render, and React re-renders this component
// whenever the form state changes — the field would twitch as you typed.
const STALKS = [
  { x: -10, h: 118, d: 0.0, t: 5.2, s: 2.6 },
  { x: 38, h: 92, d: 0.9, t: 6.1, s: 3.4 },
  { x: 86, h: 136, d: 0.35, t: 4.7, s: 2.1 },
  { x: 140, h: 104, d: 1.6, t: 5.8, s: 3.0 },
  { x: 188, h: 126, d: 0.6, t: 6.6, s: 2.4 },
  { x: 243, h: 88, d: 2.1, t: 5.0, s: 3.6 },
  { x: 291, h: 150, d: 1.1, t: 7.0, s: 1.9 },
  { x: 346, h: 110, d: 0.25, t: 5.5, s: 3.1 },
  { x: 398, h: 130, d: 1.8, t: 6.3, s: 2.3 },
  { x: 452, h: 96, d: 0.75, t: 4.9, s: 3.5 },
  { x: 500, h: 142, d: 1.35, t: 6.8, s: 2.0 },
  { x: 556, h: 108, d: 0.5, t: 5.3, s: 3.2 },
];

/**
 * The stage: a full-screen page root with the scene behind and `children`
 * centred above it.
 *
 * It owns the page root rather than being dropped inside one because the
 * pointer variables have to be readable by BOTH the backdrop and the card. CSS
 * custom properties inherit down the tree and not sideways, so publishing them
 * on the scene left the card — its sibling — unable to see them. Published on
 * the common ancestor, everything underneath can read them.
 *
 * @param {number}  density      stalk rows to tile across the viewport. The row
 *                               is 600 units wide and repeats, so a wide window
 *                               gets more wheat rather than stretched wheat.
 * @param {boolean} interactive  follow the pointer and burst on click.
 */
export default function FarmScene({ children, density = 4, interactive = true, className = '' }) {
  const rows = Array.from({ length: density }, (_, r) => r);
  const stageRef = useRef(null);

  // Publishes --farm-mx/my (-1..1 from centre) and --farm-px/py (pixels) on
  // the stage, plus data-pointer="on". Everything below reads those; nothing
  // re-renders on a mouse move.
  usePointerScene(stageRef, { ripples: interactive });

  return (
    <div
      ref={stageRef}
      className={`farm-stage min-h-screen flex items-center justify-center app-bg relative overflow-x-hidden overflow-y-auto ${className}`}
    >
      <div className="farm-scene" aria-hidden="true">
        {/* A soft light that follows the cursor across the field. Positioned
            by the pixel variables, so it costs a background-position change
            rather than a moving element. */}
        <span className="farm-glow" />

        {/* ── Parallax layers ──
            Each shifts by a different amount, which is the whole illusion: the
            sky barely moves, the field moves most. The shift lives on these
            wrappers rather than on the sun/cloud/wheat themselves, because
            those already animate `transform` and an element has only one. */}
        <div className="farm-layer farm-layer-sky">
          {/* Sun, low and hazy. Its glow is the only warm note, and it is a
              radial gradient rather than a hard disc so it never reads as a
              UI element. */}
          <span className="farm-sun" />

          {/* Clouds drift on transform, not on `left`: with reduced motion the
              animation is collapsed and the element falls back to its BASE
              position, so a transform-based cloud stays where the CSS puts it
              while a `left`-based one would be parked off-screen. */}
          <span className="farm-cloud farm-cloud-a" />
          <span className="farm-cloud farm-cloud-b" />
          <span className="farm-cloud farm-cloud-c" />

          {/* Rays turning slowly behind the sun. One conic gradient rather
              than a dozen elements. */}
          <span className="farm-rays" />

          {/* A flock crossing the sky, strung out rather than in step. */}
          <Bird className="farm-bird-1" />
          <Bird className="farm-bird-2" />
          <Bird className="farm-bird-3" />
          <Bird className="farm-bird-4" />
        </div>

        {/* Skyline: turbines standing on the far hills. Their own layer, so
            they sit between the sky and the hills in the parallax order. */}
        <div className="farm-layer farm-layer-ridge">
          <Turbine className="farm-turbine-1" />
          <Turbine className="farm-turbine-2" />
          <Turbine className="farm-turbine-3" />
        </div>

        <div className="farm-layer farm-layer-motes">
          {/* Seed motes on the breeze. Nine is enough to read as drifting
              without turning into snowfall. */}
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} className={`farm-mote farm-mote-${i + 1}`} />
          ))}

          {/* Leaves tumbling down, each spinning on its own axis. */}
          {Array.from({ length: 6 }, (_, i) => (
            <span key={`l${i}`} className={`farm-leaf-fall farm-leaf-fall-${i + 1}`} />
          ))}

          {/* Five, at different sizes and on different paths, so they read as
              a few insects sharing a field rather than a repeated sprite. */}
          <Butterfly className="farm-bf-1" />
          <Butterfly className="farm-bf-2" />
          <Butterfly className="farm-bf-3" />
          <Butterfly className="farm-bf-4" />
          <Butterfly className="farm-bf-5" />
        </div>

        {/* Rolling fields. Three bands at different opacities give depth; the
            back one is nearly invisible and is doing the work of a horizon. */}
        <svg className="farm-hills farm-layer farm-layer-hills" viewBox="0 0 1440 320" preserveAspectRatio="none">
          <path className="farm-hill farm-hill-back"
            d="M0 196 C 180 150 320 206 520 186 C 740 164 880 214 1080 192 C 1240 174 1360 198 1440 188 L1440 320 L0 320Z" />
          <path className="farm-hill farm-hill-mid"
            d="M0 236 C 200 196 360 250 560 232 C 780 212 920 258 1120 238 C 1280 222 1380 244 1440 236 L1440 320 L0 320Z" />
          <path className="farm-hill farm-hill-front"
            d="M0 276 C 220 250 380 290 600 278 C 820 266 980 296 1200 282 C 1330 274 1400 286 1440 280 L1440 320 L0 320Z" />
        </svg>

        {/* A fence running along the field edge, in its own parallax band so
            it reads as nearer than the hills and further than the wheat. */}
        <svg className="farm-fence farm-layer farm-layer-fence" viewBox="0 0 1200 60" preserveAspectRatio="none">
          <path className="farm-fence-rail" d="M0 22 H1200 M0 38 H1200" />
          {Array.from({ length: 25 }, (_, i) => (
            <path key={i} className="farm-fence-post" d={`M${i * 50 + 12} 10 V54`} />
          ))}
        </svg>

        {/* The wheat row, tiled. preserveAspectRatio is deliberately NOT
            "none" here — stretching a viewBox to the window width would squash
            the grain heads into ovals on a wide screen. Each tile keeps its
            shape and the row simply repeats. */}
        <div className="farm-field farm-layer farm-layer-field">
          {/* --row-pos is the row's own centre as -1..1 across the stage. The
              CSS bends each row by the SIGNED difference between it and the
              pointer, so the wheat parts away from the cursor on both sides
              instead of the whole field leaning one way together. */}
          {rows.map((r) => (
            <svg
              key={r}
              className="farm-row"
              style={{ '--row-pos': (((r + 0.5) / density) * 2 - 1).toFixed(3) }}
              viewBox="0 0 600 160"
              preserveAspectRatio="xMidYMax meet"
            >
              {STALKS.map((st, i) => (
                <g key={i} transform={`translate(${st.x} 0)`}>
                  <WheatStalk height={st.h} delay={st.d + r * 0.4} duration={st.t} sway={st.s} />
                </g>
              ))}
            </svg>
          ))}
        </div>
      </div>

      {/* The card. .farm-tilt lifts it above the backdrop and carries the
          pointer tilt — which must not go on the card itself, because the card
          runs its own `anim-rise` entrance on `transform`. */}
      <div className="farm-tilt">{children}</div>
    </div>
  );
}
