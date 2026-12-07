// ── White labels on filled buttons ────────────────────────────────────────────
// Every button in this app that carries a white label is one of these, and the
// fill it ends up with is NOT always the one it was authored with: most are
// repainted to the theme's own btnFrom, a handful are corrected because the
// raw Tailwind value was too light, and the rest render as authored.
//
// The reason this test exists: the authored value and the rendered value were
// confused once already. `bg-emerald-600` reads as 3.77:1 against white if you
// look it up in Tailwind, and 4.59:1 as it actually paints on Forest Green,
// because theme.js overrides it. A test that checks the source colour proves
// nothing; this one resolves the stylesheet and composites what lands.
//
// The pairs are DISCOVERED from the source rather than listed here, so a new
// white-on-colour button is covered the day it is written.

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import postcss from 'postcss';
import { THEMES, buildCSS } from '../utils/theme.js';

const SRC = path.join(process.cwd(), 'src');

const hex = (h) => {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
};
const parseColor = (c) => {
  c = String(c).trim();
  if (/^#[0-9a-f]{3,8}$/i.test(c)) return hex(c);
  const m = c.match(/^rgba?\(([^)]+)\)$/i);
  if (!m) return null;
  const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
  return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
};
const lum = ([r, g, b]) => {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const WHITE = [255, 255, 255, 1];

// Tailwind's own values, for the classes the theme leaves alone — those paint
// exactly as authored, and still have to clear the bar.
import { createRequire } from 'module';
const TAILWIND = createRequire(import.meta.url)('tailwindcss/colors');
const authored = (cls) => {
  const m = cls.replace(/^hover:/, '').match(/^bg-([a-z]+)-(\d00)$/);
  const v = m && TAILWIND[m[1]] && TAILWIND[m[1]][m[2]];
  return typeof v === 'string' ? hex(v) : null;
};

/** Every .jsx/.js file under src, tests excluded. */
function sourceFiles(dir = SRC, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'test') sourceFiles(full, out); }
    else if (/\.jsx?$/.test(e.name)) out.push(full);
  }
  return out;
}

/**
 * Classes used ON THE SAME ELEMENT as a white label. className strings are
 * built with template literals and ternaries, so the unit is the className
 * expression — a run of class-looking text between quotes or braces.
 */
function whiteLabelFills() {
  const found = new Map();  // class -> where it was seen
  for (const file of sourceFiles()) {
    const text = fs.readFileSync(file, 'utf8');
    for (const line of text.split('\n')) {
      if (!line.includes('text-white')) continue;
      for (const m of line.matchAll(/\bbg-([a-z]+)-(\d00)\b/g)) {
        const cls = `bg-${m[1]}-${m[2]}`;
        if (!found.has(cls)) found.set(cls, `${path.relative(process.cwd(), file)}`);
      }
      for (const m of line.matchAll(/\bhover:bg-([a-z]+)-(\d00)\b/g)) {
        const cls = `hover:bg-${m[1]}-${m[2]}`;
        if (!found.has(cls)) found.set(cls, `${path.relative(process.cwd(), file)}`);
      }
    }
  }
  return found;
}

/**
 * Every class's winning background, from ONE walk of the sheet.
 *
 * Built as a table rather than queried per class: the sheet is ~176KB and
 * there are fifteen themes, so re-parsing it for each of the twenty-eight
 * button classes meant 420 full parses and a test that timed out under load.
 *
 * Later declarations win. `.bg-x.text-white` is recorded against `bg-x`
 * because the elements in question carry both classes, and it is emitted
 * after the bare rule precisely so it lands.
 */
function fillTable(css) {
  const table = new Map();
  postcss.parse(css).walkRules((r) => {
    if (r.parent.type !== 'root') return;
    let value = null;
    r.walkDecls((d) => {
      if (d.prop === 'background' || d.prop === 'background-color') {
        const c = parseColor(d.value.replace(/\s*!important\s*$/, ''));
        if (c) value = c;
      }
    });
    if (!value) return;
    for (const sel of r.selector.split(',')) {
      const m = sel.trim().match(/^\.((?:[\w-]|\\[:/])+)(?:\.text-white)?(?::hover)?$/);
      if (!m) continue;
      table.set(m[1].replace(/\\([:/])/g, '$1'), value);
    }
  });
  return table;
}

const TABLES = new Map();
const tableFor = (key, t) => {
  if (!TABLES.has(key)) TABLES.set(key, fillTable(buildCSS(t, '')));
  return TABLES.get(key);
};

describe('white labels on filled buttons', () => {
  const pairs = whiteLabelFills();

  it('finds the buttons to check in the first place', () => {
    // If the scan silently matched nothing, every assertion below would pass
    // and the suite would be worthless.
    expect(pairs.size).toBeGreaterThan(20);
    expect([...pairs.keys()]).toContain('bg-emerald-600');
    expect([...pairs.keys()]).toContain('hover:bg-amber-500');
    // and every one of them must resolve to a colour, repainted or authored
    const table = tableFor('dark_green', THEMES.dark_green);
    for (const cls of pairs.keys()) {
      expect(table.get(cls) || authored(cls), `${cls} resolves to nothing`).toBeTruthy();
    }
  });

  it('clears 4.5:1 on every theme, as rendered', () => {
    const failures = [];
    for (const [key, t] of Object.entries(THEMES)) {
      const table = tableFor(key, t);
      for (const [cls, where] of pairs) {
        // Not every class is repainted. The ones the sheet leaves alone paint
        // as Tailwind authored them, and skipping those would quietly drop
        // half the buttons out of this check.
        const fill = table.get(cls) || authored(cls);
        expect(fill, `${cls} — neither repainted nor a known Tailwind colour`).toBeTruthy();
        const r = contrast(fill, WHITE);
        if (r < 4.5) failures.push(`${t.name} (${key}) · .${cls} → rgb(${fill.slice(0, 3).map(Math.round)}) = ${r.toFixed(2)}:1   [${where}]`);
      }
    }
    if (failures.length) {
      throw new Error(`\n${failures.length} white-labelled buttons below 4.5:1:\n\n` +
        failures.map((f) => '  - ' + f).join('\n') +
        `\n\nAdd the fill to WHITE_LABEL_FILLS in src/utils/theme.js.\n`);
    }
    expect(failures).toEqual([]);
  });

  it('corrects the fills the theme leaves raw', () => {
    // These are the specific ones that were failing: chips and hover states
    // the bridge deliberately does not touch.
    const table = tableFor('dark_green', THEMES.dark_green);
    for (const cls of ['bg-amber-600', 'bg-green-600', 'bg-blue-500', 'hover:bg-amber-500', 'hover:bg-red-500']) {
      const fill = table.get(cls);
      expect(fill, `${cls} has no resolved fill`).toBeTruthy();
      expect(contrast(fill, WHITE), `${cls}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('leaves the same class alone where it carries coloured text', () => {
    // .bg-amber-600 on a tinted chip with amber text must not be darkened —
    // which is why the correction is scoped to .text-white.
    const css = buildCSS(THEMES.dark_green, '');
    expect(css).toContain('.bg-amber-600.text-white');
    expect(css).not.toMatch(/^\s*\.bg-amber-600\s*\{/m);
  });
});

describe('glass does not undo any of it', () => {
  it('can actually beat the solid repaint', () => {
    // The solid repaints are !important. A glass rule without !important
    // loses, and the button keeps an opaque fill with a blur behind it that
    // nothing shows through — which is what shipped before this test existed.
    const css = buildCSS(THEMES.golden_hour, '');
    const rule = css.match(/\[data-btn-style="glass"\] \.bg-emerald-600 \{([^}]*)\}/);
    expect(rule, 'glass rule for bg-emerald-600').toBeTruthy();
    expect(rule[1]).toMatch(/background-color:[^;]*!important/);
    expect(rule[1]).toMatch(/background-image:[^;]*!important/);
  });

  it('tints from the colour that renders, not the one that was authored', () => {
    // Golden Hour paints .bg-emerald-600 brown. Glass must stay brown; an
    // emerald tint would mean the style switch changed the hue.
    const t = THEMES.golden_hour;
    const css = buildCSS(t, '');
    const m = css.match(/\[data-btn-style="glass"\] \.bg-emerald-600 \{[^}]*background-color:\s*(rgba\([^)]*\))/);
    const tint = parseColor(m[1]);
    const brown = hex(t.btnFrom);
    expect(tint.slice(0, 3)).toEqual(brown.slice(0, 3));
  });

  it('keeps every glass fill legible too', () => {
    const over = (fg, bg) => [0, 1, 2].map((i) => fg[3] * fg[i] + (1 - fg[3]) * bg[i]);
    const ground = (t) => {
      const cb = parseColor(t.cardBg);
      return over(cb, hex(t.bg));
    };
    for (const [key, t] of Object.entries(THEMES)) {
      const css = buildCSS(t, '');
      for (const cls of ['bg-emerald-600', 'bg-amber-600', 'bg-green-600', 'bg-red-600']) {
        const m = css.match(new RegExp(`\\[data-btn-style="glass"\\] \\.${cls} \\{[^}]*background-color:\\s*(rgba\\([^)]*\\))`));
        expect(m, `${key} ${cls}`).toBeTruthy();
        const r = contrast([...over(parseColor(m[1]), ground(t)), 1], WHITE);
        expect(r, `${key} · glass .${cls} = ${r.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
