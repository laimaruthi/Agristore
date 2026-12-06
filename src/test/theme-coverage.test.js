/**
 * Theme coverage audit.
 *
 * Fails when JSX reaches for a colour Tailwind utility that the theme bridge
 * cannot adapt — the exact defect behind "some places the colour isn't
 * visible": an unmapped class keeps its raw Tailwind value, so a label written
 * as light green stays light green on a white card, and a panel written as
 * near-black stays near-black on a light theme.
 *
 * This checks the REAL generated CSS. The previous version compared against a
 * hand-written allowlist, which was a second statement of the same mapping;
 * the two drifted, and the drift is what let the misses through.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { buildBridge } from '../utils/themeBridge.js';

// A representative theme of each polarity — the bridge emits the same SELECTORS
// either way, only different values, so one build is enough to enumerate them.
const SAMPLE_THEME = {
  isDark: true,
  textPrimary: '#d1fae5', textSecondary: '#9de3c4', textMuted: '#93c2a9',
  cardBorder: 'rgba(34,197,94,.2)', navActiveBg: 'rgba(16,185,129,.2)',
  sectionGradFrom: 'rgba(16,185,129,.15)', sectionGradTo: 'rgba(6,78,59,.2)',
};

/** Every class name the generated bridge actually has a rule for. */
function coveredClasses() {
  const css = buildBridge(SAMPLE_THEME);
  const covered = new Set();
  // Selectors only — skip declaration bodies, which contain colours and vars.
  for (const chunk of css.split('}')) {
    const selectors = chunk.slice(chunk.indexOf('}') + 1).split('{')[0];
    // `.hover\:bg-red-900\/30:hover` → `hover:bg-red-900/30`
    for (const m of selectors.matchAll(/\.((?:[\w-]|\\[:/])+)/g)) {
      covered.add(m[1].replace(/\\([:/])/g, '$1'));
    }
  }
  return covered;
}

/**
 * Classes the bridge deliberately does NOT map, each because the shade is only
 * ever used as one half of a solid chip of its own hue — repainting that half
 * is what breaks the contrast rather than what fixes it. Kept as explicit
 * prefixes so a new use of one is a decision, not an accident.
 */
const EXEMPT = [
  // Filled accent buttons and their white labels: the surface carries its own
  // contrast and is handled by the FILLED_BUTTONS rules in App.jsx.
  /^(hover:|focus:)?bg-[a-z]+-(400|500|600|700)$/,
  // Light chips (gold/silver/bronze rank medals, delivery pills on the printed
  // white invoice) and the dark ink written on them.
  /^(hover:|focus:)?bg-[a-z]+-(50|100|200|300)$/,
  /^(hover:|focus:)?text-[a-z]+-(50|100|700|800|900|950)(\/\d+)?$/,
  // Hairlines on the printed white document, which opts out of the bridge
  // wholesale (see the #invoice-print rules in App.jsx).
  /^(hover:|focus:)?(border|divide)-[a-z]+-(50|100|200|300)(\/\d+)?$/,
  // white / black are not hues: overlays, scrims and button labels.
  /^(hover:|focus:|group-hover:)?(text|bg|border|divide|ring|placeholder|from|to|via)-(white|black)(\/\d+)?$/,
  // Multi-colour decorative gradients on the dashboard KPI tiles. These are
  // deliberately NOT the theme's colour — they distinguish one metric from the
  // next — and they only ever sit under white text on a filled tile.
  /^(hover:)?(from|to|via)-(?!emerald)[a-z]+-\d+(\/\d+)?$/,
  // focus:text-white on the skip link, over a filled emerald surface.
  /^focus:text-white$/,
];

const CLASS_RE =
  /(?:hover:|focus:|group-hover:)?(?:text|bg|border|divide|ring|placeholder|from|to|via)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)(?:-\d+)?(?:\/\d+)?/g;

const SRC_ROOT = join(__dirname, '..');

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === 'test' || name === 'node_modules') continue;
      out.push(...walk(full));
    } else if (/\.jsx?$/.test(name) && !name.endsWith('.corrupted')) {
      out.push(full);
    }
  }
  return out;
}

describe('theme coverage: every colour class in the UI must be themed', () => {
  const covered = coveredClasses();
  // utils/theme.js and utils/themeBridge.js AUTHOR the stylesheet — the class
  // names inside their CSS strings are the mapping itself, not uses of it.
  const files = walk(SRC_ROOT).filter(
    (f) => !/(^|[/\\])(theme|themeBridge)\.js$/.test(f)
  );

  it('the generator covers the utilities it claims to', () => {
    // Guards the regex that reads the selectors back out: if the shape of the
    // generated CSS changes, this fails loudly instead of silently reporting
    // that nothing is covered.
    expect(covered.has('text-emerald-500/50')).toBe(true);
    expect(covered.has('hover:bg-emerald-900/40')).toBe(true);
    expect(covered.has('border-amber-700/30')).toBe(true);
    expect(covered.has('text-gray-500')).toBe(true);
    expect(covered.size).toBeGreaterThan(3000);
  });

  it('no file uses a colour class the bridge cannot adapt', () => {
    const violations = [];
    for (const file of files) {
      const matches = readFileSync(file, 'utf8').match(CLASS_RE) || [];
      const bad = [...new Set(matches)].filter(
        (c) => !covered.has(c) && !EXEMPT.some((re) => re.test(c))
      );
      if (bad.length) violations.push(`${file.slice(SRC_ROOT.length + 1)}: ${bad.join(', ')}`);
    }

    if (violations.length) {
      throw new Error(
        `\n${violations.length} file(s) use colour classes the theme bridge does not map:\n\n` +
        violations.map((v) => '  - ' + v).join('\n') +
        `\n\nFix: use .t-primary / .t-secondary / .t-muted, pick a shade the bridge covers,` +
        `\nor extend buildBridge() in src/utils/themeBridge.js.\n`
      );
    }
    expect(violations).toEqual([]);
  });
});
