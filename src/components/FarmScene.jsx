// ── FarmScene ─────────────────────────────────────────────────────────────────
// The backdrop behind the sign-in and licence-activation screens: a golden-hour
// field at sunset. Three parts, in depth order:
//
//   1. A sky gradient, painted as a plain div.
//   2. An SVG band — glowing sun, two drifting clouds, three hill ridges. Each
//      sits in its own parallax layer so the scene has depth when the pointer
//      moves (see .farm-layer-* in index.css).
//   3. A canvas of wheat along the bottom edge, with spring physics, plus
//      drifting pollen. Canvas rather than SVG because there are ~100 stalks
//      each integrating a velocity every frame; that many animated DOM nodes
//      is what makes a login screen feel heavy.
//
// It is DECORATION. aria-hidden, nothing focusable, and every animation stops
// for prefers-reduced-motion — the scene still renders, it just holds still.
//
// Unlike the rest of the app this uses a FIXED palette rather than the --t-*
// theme tokens. The sign-in screen is shown before a theme is chosen and is
// the one branded moment in the product; the sunset is the design, not a
// recolourable surface.

import { useEffect, useRef } from "react";
import { usePointerScene } from "../hooks/usePointerScene";

// Wing hues, chosen rather than randomised. The backdrop is red through amber
// into olive, so the cool half of this list is what gives the butterflies
// contrast; the warm half ties them back to the field.
const BUTTERFLY_HUES = [
  278,  // violet
  214,  // royal blue
  178,  // teal
  320,  // magenta
  354,  // crimson
  38,   // marigold
  16,   // burnt orange
  52,   // gold
];

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * @param {{children?: React.ReactNode, className?: string, density?: number}} props
 *   `density` scales the wheat: stalks are spaced `18 - density` px apart, so a
 *   lighter scene can be asked for on a screen that is mostly dialog.
 */
export default function FarmScene({ children, className = "", density = 5 }) {
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  usePointerScene(stageRef);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage || typeof canvas.getContext !== "function") return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const reduced = prefersReducedMotion();
    let w = 0, h = 0, stalks = [], pollen = [], flyers = [], raf = 0, running = true;
    const mouse = { x: -9999, y: -9999, vx: 0, active: false };

    // Deterministic layout: a field that re-randomises on every keystroke
    // reads as the page glitching. Seeded so a resize redraws the SAME field.
    let seed = 1337;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

    const build = () => {
      seed = 1337;
      stalks = [];
      const spacing = Math.max(9, 18 - density) * (w < 640 ? 1.25 : 1);
      const count = Math.ceil(w / spacing) + 2;
      for (let i = 0; i < count; i++) {
        const x = i * spacing + (rnd() - 0.5) * 8;
        // Taller towards the edges, so the field frames the card instead of
        // growing across it.
        const edge = Math.abs(x / Math.max(w, 1) - 0.5) * 2;
        stalks.push({
          x,
          height: 70 + rnd() * 60 + edge * 80,
          angle: 0, vel: 0,
          phase: rnd() * Math.PI * 2,
          swaySpeed: 0.0014 + rnd() * 0.001,
          swayAmp: 0.05 + rnd() * 0.05,
          hue: rnd() * 14,
          grains: 4 + Math.floor(rnd() * 3),
        });
      }
      // ── Flying things ──────────────────────────────────────────────────
      // Three kinds, because one kind repeated reads as a pattern rather than
      // as life. They differ in how they MOVE, not just how they look:
      //
      //   butterfly — slow, wandering, bobs vertically with each wingbeat
      //   dragonfly — fast and straight, then stops dead and hovers
      //   bee       — small, tight, jittery orbit around a drifting anchor
      //
      // All kept to the upper field: insects crossing the sign-in card would
      // pull the eye off the thing the page is for.
      flyers = [];
      const KINDS = [
        { kind: "butterfly", n: w < 640 ? 5 : 9 },
        { kind: "dragonfly", n: w < 640 ? 1 : 2 },
        { kind: "bee",       n: w < 640 ? 3 : 5 },
      ];
      for (const { kind, n } of KINDS) {
        for (let i = 0; i < n; i++) {
          flyers.push({
            kind,
            x: rnd() * w,
            y: h * (0.12 + rnd() * 0.5),
            // Anchor the bees orbit around; the others drift from it.
            ax: rnd() * w,
            ay: h * (0.12 + rnd() * 0.5),
            dir: rnd() < 0.5 ? -1 : 1,
            speed: kind === "dragonfly" ? 1.5 + rnd() * 1.2
                 : kind === "bee" ? 0.5 + rnd() * 0.5
                 : 0.35 + rnd() * 0.35,
            phase: rnd() * Math.PI * 2,
            wing: rnd() * Math.PI * 2,
            // Wingbeat rate is the main tell between them.
            wingSpeed: kind === "butterfly" ? 0.22 : kind === "dragonfly" ? 0.75 : 0.95,
            size: kind === "butterfly" ? 7 + rnd() * 5
                : kind === "dragonfly" ? 6 + rnd() * 3
                : 2.4 + rnd() * 1.2,
            // Butterflies take a hue from a CURATED list rather than a random
            // one. Random hues against a red-orange sky land mostly in the
            // same muddy band; picking deliberately keeps the cool wings —
            // violet, teal, blue — which are the ones that actually read
            // against a sunset.
            hue: kind === "butterfly" ? BUTTERFLY_HUES[Math.floor(rnd() * BUTTERFLY_HUES.length)]
               : kind === "dragonfly" ? 196 + rnd() * 24
               : 44 + rnd() * 8,
            // A second, lighter tone for the wing margins and spots. Real
            // wings are two-tone; one flat colour reads as a paper cutout.
            tone: 58 + rnd() * 18,
            spots: rnd() < 0.65,
            // Dragonflies pause mid-flight; the others never do.
            hold: 0,
          });
        }
      }

      pollen = [];
      const motes = w < 640 ? 24 : 42;
      for (let i = 0; i < motes; i++) {
        pollen.push({
          x: rnd() * w, y: rnd() * h,
          r: 0.8 + rnd() * 1.6,
          vx: (rnd() - 0.5) * 0.18,
          vy: -0.05 - rnd() * 0.16,
          a: 0.25 + rnd() * 0.45,
          tw: rnd() * Math.PI * 2,
        });
      }
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = stage.getBoundingClientRect();
      w = Math.max(1, Math.round(r.width));
      h = Math.max(1, Math.round(r.height));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
    };

    const draw = (time) => {
      ctx.clearRect(0, 0, w, h);

      // Pollen drifting up through the field.
      for (const p of pollen) {
        if (!reduced) {
          p.x += p.vx; p.y += p.vy; p.tw += 0.03;
          if (p.y < -10) { p.y = h + 10; p.x = rnd() * w; }
          if (p.x < -10) p.x = w + 10;
          if (p.x > w + 10) p.x = -10;
        }
        const a = p.a * (reduced ? 1 : 0.65 + Math.sin(p.tw) * 0.35);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(254, 250, 224, ${a})`;
        ctx.fill();
      }

      for (const s of stalks) {
        if (!reduced) {
          const natural = Math.sin(time * s.swaySpeed + s.phase) * s.swayAmp;

          // The pointer pushes stalks aside. Measured at the TIP, so the field
          // parts around the cursor rather than the whole stalk reacting to a
          // cursor nowhere near its head.
          if (mouse.active) {
            const tipX = s.x + Math.sin(s.angle) * s.height;
            const tipY = h - Math.cos(s.angle) * s.height;
            const d = Math.hypot(tipX - mouse.x, tipY - mouse.y);
            if (d < 155) {
              const strength = 1 - d / 155;
              const dir = tipX - mouse.x >= 0 ? 1 : -1;
              s.vel += dir * strength * 0.045 + mouse.vx * strength * 0.0018;
            }
          }

          // Hooke's law with damping: the stalk springs back towards its
          // natural sway instead of snapping to it.
          s.vel += (natural - s.angle) * 0.045;
          s.vel *= 0.87;
          s.angle = Math.max(-0.95, Math.min(0.95, s.angle + s.vel));
        }

        const tipX = s.x + Math.sin(s.angle) * s.height;
        const tipY = h - Math.cos(s.angle) * s.height;
        const cx = s.x + Math.sin(s.angle * 0.45) * (s.height * 0.55);
        const cy = h - Math.cos(s.angle * 0.45) * (s.height * 0.55);

        ctx.beginPath();
        ctx.moveTo(s.x, h + 4);
        ctx.quadraticCurveTo(cx, cy, tipX, tipY);
        ctx.strokeStyle = `hsla(${36 + s.hue}, 65%, 58%, 0.72)`;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = `hsla(${40 + s.hue}, 82%, 66%, 0.88)`;
        for (let g = 0; g < s.grains; g++) {
          const t = 0.74 + (g / s.grains) * 0.25;
          const gx = (1 - t) * (1 - t) * s.x + 2 * (1 - t) * t * cx + t * t * tipX;
          const gy = (1 - t) * (1 - t) * (h + 4) + 2 * (1 - t) * t * cy + t * t * tipY;
          const side = g % 2 === 0 ? 1 : -1;
          ctx.save();
          ctx.translate(gx, gy);
          ctx.rotate(s.angle + side * 0.45);
          ctx.beginPath();
          ctx.ellipse(side * 3.5, 0, 5, 2.1, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      drawFlyers(time);
    };

    /**
     * Butterflies, dragonflies and bees.
     *
     * Drawn after the wheat so they pass in FRONT of the field, and each one
     * veers away from the pointer — the same instinct the stalks have, which
     * is what ties the scene together instead of leaving the cursor affecting
     * only one layer.
     */
    const drawFlyers = (time) => {
      for (const f of flyers) {
        if (!reduced) {
          if (f.kind === "dragonfly") {
            // Dart, then hover. The pause is what makes it read as a
            // dragonfly rather than a fast butterfly.
            if (f.hold > 0) {
              f.hold -= 1;
              f.y += Math.sin(time * 0.004 + f.phase) * 0.35;
            } else {
              f.x += f.dir * f.speed;
              f.y += Math.sin(time * 0.0012 + f.phase) * 0.5;
              if (rnd() < 0.006) f.hold = 40 + rnd() * 70;
            }
          } else if (f.kind === "bee") {
            // A tight orbit around an anchor that itself drifts, so the path
            // never repeats exactly.
            f.ax += f.dir * 0.22;
            f.ay += Math.sin(time * 0.0007 + f.phase) * 0.18;
            f.x = f.ax + Math.cos(time * 0.01 + f.phase) * 14;
            f.y = f.ay + Math.sin(time * 0.013 + f.phase) * 10;
          } else {
            // Wandering, and bobbing in time with the wings — a butterfly
            // loses height on the upstroke.
            f.x += f.dir * f.speed;
            f.y += Math.sin(time * 0.0018 + f.phase) * 0.7 + Math.sin(f.wing) * 0.35;
          }

          // Veer away from the pointer.
          if (mouse.active) {
            const dx = f.x - mouse.x, dy = f.y - mouse.y;
            const d = Math.hypot(dx, dy);
            if (d < 120 && d > 0.01) {
              const push = (1 - d / 120) * 2.2;
              f.x += (dx / d) * push;
              f.y += (dy / d) * push;
              f.ax += (dx / d) * push;
              f.wing += 0.25;        // startled: beat faster
            }
          }

          f.wing += f.wingSpeed;

          // Wrap horizontally; keep them out of the wheat and off the top.
          if (f.x < -40) { f.x = w + 40; f.ax = f.x; }
          if (f.x > w + 40) { f.x = -40; f.ax = f.x; }
          const floor = h * 0.72, ceil = h * 0.06;
          if (f.y > floor) { f.y = floor; f.ay = floor; }
          if (f.y < ceil) { f.y = ceil; f.ay = ceil; }
        }

        const flap = Math.abs(Math.sin(f.wing));
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.scale(f.dir, 1);

        if (f.kind === "butterfly") {
          // Four wings: the pair behind is smaller and lags, which is what
          // stops it looking like a flapping rectangle. Each wing is painted
          // twice — the main colour, then a lighter margin — and most carry a
          // spot, so no two in the scene are quite the same.
          for (const [sx, sy, sc] of [[-1, -1, 1], [1, -1, 1], [-1, 1, 0.7], [1, 1, 0.7]]) {
            const wx = f.size * (0.35 + flap * 0.55) * sc;
            const wy = f.size * 0.62 * sc;
            ctx.save();
            ctx.scale(sx, sy);

            ctx.fillStyle = `hsla(${f.hue}, 88%, 60%, 0.86)`;
            ctx.beginPath();
            ctx.ellipse(f.size * 0.55, f.size * 0.3, wx, wy, -0.5, 0, Math.PI * 2);
            ctx.fill();

            // Lighter outer margin, drawn as a smaller ellipse pushed towards
            // the wing tip.
            ctx.fillStyle = `hsla(${(f.hue + 24) % 360}, 92%, ${f.tone}%, 0.75)`;
            ctx.beginPath();
            ctx.ellipse(f.size * 0.78, f.size * 0.42, wx * 0.5, wy * 0.46, -0.5, 0, Math.PI * 2);
            ctx.fill();

            if (f.spots) {
              ctx.fillStyle = "rgba(255, 250, 235, 0.72)";
              ctx.beginPath();
              ctx.ellipse(f.size * 0.6, f.size * 0.3, wx * 0.17, wy * 0.17, 0, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          ctx.fillStyle = "rgba(48, 32, 16, 0.78)";
          ctx.beginPath();
          ctx.ellipse(0, 0, f.size * 0.13, f.size * 0.5, 0, 0, Math.PI * 2);
          ctx.fill();
          // Antennae. Tiny, but their absence is what makes a butterfly read
          // as a pair of leaves.
          ctx.strokeStyle = "rgba(48, 32, 16, 0.6)";
          ctx.lineWidth = 0.9;
          for (const d of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(0, -f.size * 0.45);
            ctx.quadraticCurveTo(d * f.size * 0.2, -f.size * 0.8, d * f.size * 0.42, -f.size * 0.85);
            ctx.stroke();
          }
        } else if (f.kind === "dragonfly") {
          // Long body, four narrow wings held wide — a dragonfly's wings blur
          // rather than flap, so they barely change shape.
          ctx.strokeStyle = `hsla(${f.hue}, 55%, 72%, ${0.3 + flap * 0.25})`;
          ctx.lineWidth = 1.4;
          for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            ctx.beginPath();
            ctx.ellipse(ox * f.size * 0.3, oy * f.size * 0.22, f.size * 0.95, f.size * 0.2, oy * 0.3, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.fillStyle = `hsla(${f.hue}, 45%, 46%, 0.8)`;
          ctx.beginPath();
          ctx.ellipse(0, 0, f.size * 1.1, f.size * 0.15, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Bee: a body and a blur. At this size anything more is invisible.
          ctx.fillStyle = `hsla(${f.hue}, 90%, 58%, 0.85)`;
          ctx.beginPath();
          ctx.ellipse(0, 0, f.size, f.size * 0.72, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(255, 250, 230, ${0.25 + flap * 0.3})`;
          ctx.beginPath();
          ctx.ellipse(0, -f.size * 0.7, f.size * 1.1, f.size * 0.4, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    };

    const frame = (t) => {
      if (!running) return;
      draw(t);
      // Reduced motion still paints one settled frame; it just does not keep
      // asking for more.
      if (!reduced) raf = requestAnimationFrame(frame);
    };

    const onMove = (e) => {
      const r = stage.getBoundingClientRect();
      const x = e.clientX - r.left;
      mouse.vx = x - (mouse.active ? mouse.x : x);
      mouse.x = x;
      mouse.y = e.clientY - r.top;
      mouse.active = true;
    };
    const onLeave = () => { mouse.active = false; mouse.vx = 0; };

    resize();
    // Paint one frame synchronously. requestAnimationFrame does not run while
    // the window is not being composited — behind another app, minimised,
    // occluded — so relying on it for the FIRST frame left the field and the
    // insects blank until the window was focused. Measured: zero opaque pixels
    // on a 3456x1932 canvas with the window in the background.
    draw(0);
    raf = requestAnimationFrame(frame);
    // A canvas that stopped while the window was occluded would freeze
    // mid-sway; rAF does not run without frame production, so the loop is
    // restarted when the document becomes visible again.
    const onVisible = () => {
      if (document.visibilityState === "visible" && running && !reduced) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(frame);
      }
    };

    window.addEventListener("resize", resize);
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [density]);

  return (
    // overflow-y-auto, not hidden: a centred flex child taller than its
    // container overflows in BOTH directions, and the half above the top edge
    // cannot be scrolled to. With the stage clipped, the Sign In button was
    // unreachable at 800x520 — which happens whenever DevTools is docked, not
    // only on a small screen.
    <div
      ref={stageRef}
      className={`farm-stage min-h-screen flex items-center justify-center app-bg relative overflow-x-hidden overflow-y-auto ${className}`}
    >
      <div className="farm-scene" aria-hidden="true">
        <div className="farm-sky" />

        <svg
          className="farm-sky-svg"
          viewBox="0 0 1440 900"
          fill="none"
          preserveAspectRatio="xMidYMax slice"
        >
          <defs>
            <radialGradient id="farmSunGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fff8dc" stopOpacity="0.96" />
              <stop offset="35%" stopColor="#f6bd60" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#f4a261" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="farmHillFar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9e6240" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#606c38" stopOpacity="0.92" />
            </linearGradient>
            <linearGradient id="farmHillMid" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#606c38" />
              <stop offset="100%" stopColor="#384922" />
            </linearGradient>
            <linearGradient id="farmHillNear" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#283618" />
              <stop offset="100%" stopColor="#19230e" />
            </linearGradient>
          </defs>

          <g className="farm-layer farm-layer-sun">
            <g className="farm-sun-pulse">
              <circle cx="1060" cy="255" r="220" fill="url(#farmSunGlow)" />
              <circle cx="1060" cy="255" r="68" fill="#fff5d6" fillOpacity="0.94" />
            </g>
          </g>

          <g className="farm-layer farm-layer-clouds">
            <g className="farm-drift-a" opacity="0.36">
              <path d="M160 190C160 172 178 158 198 158C207 138 228 126 254 126C284 126 308 144 314 168C334 169 350 182 350 198C350 214 336 226 318 226H192C174 226 160 210 160 190Z" fill="#fff3db" />
            </g>
            <g className="farm-drift-b" opacity="0.28">
              <path d="M780 140C780 126 794 115 810 115C818 99 836 88 858 88C884 88 905 104 910 124C926 125 940 136 940 149C940 162 928 172 912 172H806C792 172 780 158 780 140Z" fill="#fff3db" />
            </g>
          </g>

          <g className="farm-layer farm-layer-ridge">
            <path d="M-40 535C180 460 360 445 560 495C760 545 960 450 1180 430C1290 420 1375 435 1480 455V940H-40V535Z" fill="url(#farmHillFar)" />
          </g>

          {/* Terraced farmland. The dashed and hairline strokes are the field
              boundaries — they are what make it read as worked land rather
              than a plain gradient. */}
          <g className="farm-layer farm-layer-terrace">
            <path d="M-40 615C240 530 490 545 740 620C980 692 1210 580 1480 545V940H-40V615Z" fill="url(#farmHillMid)" />
            <path d="M-40 655C260 580 510 595 755 665C995 732 1220 630 1480 595" stroke="#f4a261" strokeOpacity="0.24" strokeWidth="2" strokeDasharray="10 10" />
            <path d="M-40 700C280 635 530 650 775 715C1010 775 1235 680 1480 650" stroke="#fefae0" strokeOpacity="0.16" strokeWidth="1.5" />
          </g>

          <g className="farm-layer farm-layer-near">
            <path d="M-40 755C280 695 590 780 910 745C1140 720 1310 685 1480 670V940H-40V755Z" fill="url(#farmHillNear)" />
          </g>
        </svg>

        <canvas ref={canvasRef} className="farm-canvas" />
      </div>

      {/* .farm-tilt lifts the card above the backdrop and carries the pointer
          tilt. Keeping the card out of .farm-scene is what leaves it
          interactive while the scene stays pointer-events: none. */}
      <div className="farm-tilt">{children}</div>
    </div>
  );
}
