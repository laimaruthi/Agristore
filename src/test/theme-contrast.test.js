/**
 * Theme contrast audit.
 *
 * theme-coverage.test.js asks "is this class mapped at all?". This asks the
 * question that actually matters: once it IS mapped, can you read it?
 *
 * It builds the real stylesheet for all fourteen themes, resolves what each
 * text utility computes to (through the var() indirection and the !important
 * cascade), composites it over the surface it is used on, and measures the
 * contrast ratio. 4.5:1 is the WCAG AA threshold for body text.
 *
 * This is the check that would have caught the reported fault directly: a
 * label written as light green on a card that the light themes paint white.
 */
import { describe, it, expect } from 'vitest';
import postcss from 'postcss';
import { THEMES, buildCSS } from '../utils/theme.js';

// ── Colour maths ──────────────────────────────────────────────────────────────
function parseColor(c) {
  c = String(c).trim();
  let m = c.match(/^#([0-9a-f]{3,8})$/i);
  if (m) {
    let h = m[1];
    if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16),
            h.length >= 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
  }
  m = c.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }
  return null;
}

/** Alpha-composite a (possibly translucent) colour over an opaque ground. */
const over = (fg, bg) => {
  const a = fg[3];
  return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1];
};

const luminance = ([r, g, b]) => {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};

const contrast = (a, b) => {
  const [l1, l2] = [luminance(a), luminance(b)];
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};

/**
 * A miniature cascade over one stylesheet: for a plain single-class selector,
 * the last declaration wins (everything in the bridge is !important, so
 * specificity never breaks the tie). var() references are resolved against the
 * :root block the same sheet declares.
 */
function resolver(css) {
  const root = postcss.parse(css);
  const vars = {};
  const byClass = new Map();

  root.walkRules((r) => {
    if (r.parent.type !== 'root') return;          // skip @media / @print
    const decls = {};
    r.walkDecls((d) => { decls[d.prop] = d.value; });
    if (r.selector.trim() === ':root') { Object.assign(vars, decls); return; }
    for (const sel of r.selector.split(',')) {
      const m = sel.trim().match(/^\.((?:[\w-]|\\[:/])+)$/);   // no descendants, no pseudos
      if (!m) continue;
      const cls = m[1].replace(/\\([:/])/g, '$1');
      byClass.set(cls, { ...(byClass.get(cls) || {}), ...decls });
    }
  });

  const deVar = (v, depth = 0) => {
    if (depth > 5 || !v) return v;
    const m = String(v).match(/var\((--[\w-]+)(?:,\s*([^)]+))?\)/);
    return m ? deVar(vars[m[1]] ?? m[2] ?? v, depth + 1) : v;
  };

  return (cls, prop) => {
    const raw = byClass.get(cls)?.[prop];
    return raw ? deVar(String(raw).replace(/\s*!important/, '').trim()) : null;
  };
}

/**
 * Real pairings taken from the pages: the utility, and the surface it is
 * written on. Every one of these appears in the JSX today.
 */
const CASES = [
  // Body copy, labels and headings — the app's own emerald skin.
  ['text-emerald-100', 'card'], ['text-emerald-200', 'card'], ['text-emerald-300', 'card'],
  ['text-emerald-400', 'card'], ['text-emerald-500', 'card'], ['text-emerald-600', 'card'],
  ['text-emerald-400/70', 'card'], ['text-emerald-400/80', 'card'], ['text-emerald-300/80', 'card'],
  ['text-emerald-200/70', 'card'], ['text-emerald-500/50', 'card'], ['text-emerald-500/60', 'card'],
  ['text-emerald-500/70', 'card'], ['text-emerald-600/40', 'card'], ['text-emerald-600/50', 'card'],
  // KPI figures and status text.
  ['text-red-300', 'card'], ['text-red-400', 'card'], ['text-red-500', 'card'],
  ['text-red-400/70', 'card'], ['text-red-400/80', 'card'],
  ['text-amber-200', 'card'], ['text-amber-300', 'card'], ['text-amber-400', 'card'],
  ['text-amber-300/70', 'card'], ['text-amber-500/60', 'card'],
  ['text-blue-300', 'card'], ['text-blue-400', 'card'], ['text-blue-400/60', 'card'],
  ['text-green-400', 'card'], ['text-cyan-400', 'card'], ['text-purple-400', 'card'],
  ['text-purple-300', 'card'], ['text-indigo-300', 'card'], ['text-violet-400', 'card'],
  // The backup / sync / update panels, written in neutral greys.
  ['text-slate-100', 'panel'], ['text-slate-300', 'panel'], ['text-slate-400', 'panel'],
  ['text-slate-500', 'panel'], ['text-gray-500', 'panel'], ['text-gray-600', 'panel'],
  // The tokens new code is supposed to use.
  ['t-primary', 'card'], ['t-secondary', 'card'], ['t-muted', 'card'],
  ['t-primary', 'page'], ['t-secondary', 'page'], ['t-muted', 'page'],
  ['t-text-success', 'card'], ['t-text-error', 'card'],
  ['t-text-warning', 'card'], ['t-text-info', 'card'],
];

describe('theme contrast: text must be readable on every theme', () => {
  const themeNames = Object.keys(THEMES);

  it('covers all fourteen themes', () => {
    expect(themeNames).toHaveLength(14);
  });

  it('every text utility clears 4.5:1 on the surface it is used on', () => {
    const failures = [];

    for (const [key, t] of Object.entries(THEMES)) {
      const get = resolver(buildCSS(t, ''));
      const page = parseColor(t.bg);
      // Cards and dropdown panels are translucent over the page background, so
      // the ground a reader actually sees is the composite, not the token.
      const grounds = {
        page,
        card: over(parseColor(t.cardBg), page),
        panel: over(parseColor(t.dropBg), page),
      };

      for (const [cls, where] of CASES) {
        const value = get(cls, 'color');
        if (!value) { failures.push(`${t.name} · .${cls} — no rule`); continue; }
        const fg = parseColor(value);
        if (!fg) { failures.push(`${t.name} · .${cls} — unparsed "${value}"`); continue; }

        const ground = grounds[where];
        const ratio = contrast(over(fg, ground), ground);
        if (ratio < 4.5) {
          failures.push(`${t.name} (${key}) · .${cls} on ${where} → ${value} = ${ratio.toFixed(2)}:1`);
        }
      }
    }

    if (failures.length) {
      throw new Error(
        `\n${failures.length} text/surface pairs fall below 4.5:1:\n\n` +
        failures.map((f) => '  - ' + f).join('\n') +
        `\n\nFix the mapping in src/utils/themeBridge.js, or the token in src/utils/theme.js.\n`
      );
    }
    expect(failures).toEqual([]);
  });
});
