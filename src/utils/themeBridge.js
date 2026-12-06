// ── Theme bridge generator ────────────────────────────────────────────────────
// The pages were written with ~1500 hardcoded Tailwind colour utilities, which
// is why "font colours auto-adapt to each theme" was never actually true. The
// hand-written bridge in App.jsx covered the utilities somebody happened to
// notice; everything it missed kept its raw Tailwind colour and so ignored the
// theme completely — a light-green label on a white card, a near-black panel on
// a light theme, a toast washed out to 9% that took its own text with it.
//
// This module generates the mappings across the whole hue x shade x opacity
// space instead, so a class nobody thought of is themed the moment it is typed.
// It is a module rather than a block inside App.jsx so that
// test/theme-coverage.test.js can import it and check the REAL output — the
// allowlist it used to compare against was a second statement of the same
// mapping, and the two drifted.
//
// NEW CODE SHOULD STILL USE .t-muted / .t-secondary / .t-primary DIRECTLY.
// This exists to carry the existing pages over, not to be extended.

// Base rgb of each Tailwind hue at shade 500, used for tinted surfaces.
const HUE_RGB = {
  red: '239,68,68', rose: '244,63,94', orange: '249,115,22', amber: '245,158,11',
  yellow: '234,179,8', green: '34,197,94', emerald: '16,185,129', teal: '20,184,166',
  cyan: '6,182,212', blue: '59,130,246', indigo: '99,102,241', violet: '139,92,246',
  purple: '168,85,247', pink: '236,72,153',
  slate: '100,116,139', gray: '107,114,128', zinc: '113,113,122', neutral: '115,115,115',
};

// Which --t-accent-* token carries each hue's meaning. Hues with no token of
// their own borrow the nearest one that does.
const ACCENT_OF = {
  red: 'red', rose: 'red', orange: 'orange', amber: 'amber', yellow: 'yellow',
  green: 'green', teal: 'teal', cyan: 'cyan', blue: 'blue', indigo: 'indigo',
  violet: 'violet', purple: 'purple', pink: 'pink',
};

const NEUTRAL_HUES = ['slate', 'gray', 'zinc', 'neutral'];
const ACCENT_HUES = Object.keys(ACCENT_OF);

/* Opacity steps. Tailwind will emit any number you type, so this is a judgement
   call rather than a closed set: it covers every step the codebase uses today
   plus the neighbouring ones somebody is likely to reach for next. The axes are
   kept this tight on purpose — the first cut of this generator enumerated every
   hue x shade x opacity x state and produced 1.1MB of CSS, re-parsed on every
   theme change. theme-coverage.test.js is what stops a step outside this list
   slipping through unnoticed. */
const TINT_OPS = [5, 10, 15, 20, 30, 40, 50, 60, 70, 80];
// At this strength the author meant "a panel", not "a wash over the page".
const SOLID_OPS = [85, 90, 95];
const TEXT_OPS = [10, 20, 30, 40, 50, 60, 70, 80, 90];

// `.text-emerald-500\/50`, `.hover\:bg-red-900\/30:hover` — neither ":" nor "/"
// is a selector character, and the state prefix is also a real pseudo-class.
const cssSel = (cls) => {
  const state = cls.startsWith('hover:') ? ':hover' : cls.startsWith('focus:') ? ':focus' : '';
  return '.' + cls.replace(/[:/]/g, (m) => '\\' + m) + state;
};

/**
 * Every class name for `prefix-hue-shade` across the requested opacity steps,
 * escaped ready for a selector list. `bare` adds the no-opacity form.
 */
const classes = (prefix, hues, shades, { ops = [], bare = true, hover = false, focus = false } = {}) => {
  const out = [];
  const states = ['', ...(hover ? ['hover:'] : []), ...(focus ? ['focus:'] : [])];
  for (const state of states) {
    for (const hue of hues) {
      for (const shade of shades) {
        if (bare) out.push(cssSel(`${state}${prefix}-${hue}-${shade}`));
        for (const op of ops) out.push(cssSel(`${state}${prefix}-${hue}-${shade}/${op}`));
      }
    }
  }
  return out;
};

const rule = (sels, body) => (sels.length ? `${sels.join(',')} { ${body} }` : '');

/**
 * The generated half of the theme bridge.
 *
 * The hand-written rules above it covered the utilities somebody happened to
 * notice; everything they missed kept its raw Tailwind colour and so ignored
 * the theme completely — a light-green label on a white card, a near-black
 * panel on a light theme, a toast washed out to 9%. Generating the mappings
 * over the hue x shade x opacity space fixes the whole class of bug at once.
 *
 * Deliberate exclusions, because these shades only ever appear ON a solid chip
 * of their own hue (a gold rank medal, a white "Restart & install" button),
 * where the raw pair is already correct and repainting one half of it would
 * destroy the contrast:
 *   text   — shades 50, 100, 700, 800, 900, 950
 *   bg     — shades 50-200 (light chips) and 300-700 bare (filled buttons)
 *   border — shades 50-300 (hairlines on the printed white document)
 */
const buildBridge = (t) => {
  const tint = (rgb, mul = 1) => `rgba(${rgb}, ${(t.isDark ? 0.16 : 0.09) * mul})`;
  const borderTint = (rgb) => `rgba(${rgb}, ${t.isDark ? 0.35 : 0.28})`;
  const out = [];

  // ── Text ───────────────────────────────────────────────────────────────────
  // Status and KPI hues resolve to their accent token, which is already picked
  // per polarity to clear 4.5:1 on the theme's own card. Hover variants are
  // bare-only: nobody writes `hover:text-red-400/70`.
  for (const hue of ACCENT_HUES) {
    out.push(rule(
      [
        ...classes('text', [hue], [200, 300, 400, 500, 600], { ops: TEXT_OPS }),
        ...classes('text', [hue], [200, 300, 400, 500], { hover: true }).filter((s) => s.includes(':hover')),
      ],
      `color: var(--t-accent-${ACCENT_OF[hue]}) !important;`
    ));
  }

  // Emerald is the app's own skin rather than a status colour: it carries body
  // copy, labels and headings, so it maps onto the theme's text ramp. Anything
  // thinned with an opacity step was a muted label to begin with — opacity can
  // never adapt per theme, because it only ever thins one fixed hue.
  out.push(rule(classes('text', ['emerald'], [100, 200, 300], { hover: true }), `color: ${t.textPrimary} !important;`));
  out.push(rule(classes('text', ['emerald'], [400, 500, 600], { hover: true }), `color: ${t.textSecondary} !important;`));
  out.push(rule(
    classes('text', ['emerald'], [100, 200, 300, 400, 500, 600], { bare: false, ops: TEXT_OPS.filter((o) => o < 70) }),
    `color: ${t.textMuted} !important;`
  ));
  out.push(rule(
    classes('text', ['emerald'], [100, 200, 300, 400, 500, 600], { bare: false, ops: TEXT_OPS.filter((o) => o >= 70) }),
    `color: ${t.textSecondary} !important;`
  ));

  // Neutral greys: the backup, sync and update panels write their body copy in
  // these. Shade 700+ is excluded — its only use is the dark half of a solid
  // light chip (the silver rank medal), where repainting it left the "2" at
  // 1.9:1 on its own pale ground.
  out.push(rule(classes('text', NEUTRAL_HUES, [100, 200], { ops: TEXT_OPS }), `color: ${t.textPrimary} !important;`));
  out.push(rule(classes('text', NEUTRAL_HUES, [300], { ops: TEXT_OPS }), `color: ${t.textSecondary} !important;`));
  out.push(rule(classes('text', NEUTRAL_HUES, [400, 500, 600], { ops: TEXT_OPS }), `color: ${t.textMuted} !important;`));

  // ── Backgrounds ────────────────────────────────────────────────────────────
  // Emerald panels are structural, not status: they are the app's own section
  // and row surfaces, so they take the theme's section gradient rather than a
  // green tint — this is what recolours the whole interface on Ocean Blue and
  // Royal Purple instead of leaving green panels behind. Hover is the nav
  // highlight for the same reason.
  const bgShades = [500, 600, 700, 800, 900, 950];
  out.push(rule(
    classes('bg', ['emerald'], bgShades, { bare: false, ops: TINT_OPS }),
    `background-color: ${t.sectionGradFrom} !important;`
  ));
  out.push(rule(
    classes('bg', ['emerald'], bgShades, { bare: false, ops: TINT_OPS, hover: true })
      .filter((s) => s.includes(':hover')),
    `background-color: ${t.navActiveBg} !important;`
  ));
  // A coloured panel IS its colour (red = danger, amber = expiring), so those
  // keep their hue and only their strength is normalised per polarity.
  for (const hue of [...ACCENT_HUES, ...NEUTRAL_HUES]) {
    out.push(rule(
      classes('bg', [hue], bgShades, { bare: false, ops: TINT_OPS }),
      `background-color: ${tint(HUE_RGB[hue])} !important;`
    ));
    out.push(rule(
      classes('bg', [hue], bgShades, { bare: false, ops: TINT_OPS, hover: true })
        .filter((s) => s.includes(':hover')),
      `background-color: ${tint(HUE_RGB[hue], 1.8)} !important;`
    ));
  }
  // Near-opaque and fully opaque dark panels are SURFACES, not tints: they have
  // to hide whatever scrolls under them, so they take the theme's own solid
  // surface rather than a wash that the page shows straight through.
  out.push(rule(
    [
      ...classes('bg', Object.keys(HUE_RGB), [800, 900, 950], { bare: false, ops: SOLID_OPS }),
      ...classes('bg', [...NEUTRAL_HUES, 'emerald'], [800, 900, 950], { bare: true }),
    ],
    'background-color: var(--t-surface-solid) !important;'
  ));

  // ── Borders and dividers ───────────────────────────────────────────────────
  // Emerald and the greys are structural hairlines and follow the card border.
  const borderShades = [400, 500, 600, 700, 800, 900, 950];
  out.push(rule(
    [
      ...classes('border', ['emerald', ...NEUTRAL_HUES], borderShades, { ops: TINT_OPS, hover: true, focus: true }),
      ...classes('divide', ['emerald', ...NEUTRAL_HUES], [700, 800, 900], { ops: TINT_OPS })
        .map((s) => `${s} > :not([hidden]) ~ :not([hidden])`),
    ],
    'border-color: var(--t-card-border) !important;'
  ));
  for (const hue of ACCENT_HUES) {
    out.push(rule(
      classes('border', [hue], borderShades, { ops: TINT_OPS, hover: true, focus: true }),
      `border-color: ${borderTint(HUE_RGB[hue])} !important;`
    ));
  }

  // ── Placeholders and focus rings ───────────────────────────────────────────
  out.push(rule(
    classes('placeholder', ['emerald', ...NEUTRAL_HUES], [400, 500, 600, 700], { ops: TEXT_OPS })
      .map((s) => `${s}::placeholder`),
    `color: ${t.textMuted} !important;`
  ));
  // A focus ring is the theme's focus ring whatever hue it was authored in —
  // including the red one on an invalid field, where the error is already said
  // by the border and the message.
  out.push(rule(
    classes('ring', ['emerald', ...ACCENT_HUES], [300, 400, 500, 600], { ops: TINT_OPS, focus: true }),
    '--tw-ring-color: var(--t-focus-ring) !important;'
  ));

  // ── Emerald gradients ──────────────────────────────────────────────────────
  // The primary button, the dashboard KPI tiles and every progress bar are
  // `from-emerald-* to-emerald-*`, which is exactly why they stayed green on
  // Ocean Blue and Royal Purple. The lighter pair maps to the theme's accent
  // and the darker pair to its button gradient, so the "today" bar still reads
  // lighter than the rest of the chart. `to-` is emitted after `from-` on
  // purpose: both set --tw-gradient-to with !important, so the later wins.
  const gradFrom = (shades, token) => rule(
    classes('from', ['emerald'], shades, { ops: [...TINT_OPS, ...SOLID_OPS], hover: true }),
    `--tw-gradient-from: var(${token}) var(--tw-gradient-from-position) !important;
    --tw-gradient-to: rgba(0,0,0,0) var(--tw-gradient-to-position) !important;
    --tw-gradient-stops: var(--tw-gradient-from), var(--tw-gradient-to) !important;`
  );
  out.push(gradFrom([300, 400, 500], '--t-accent-from'));
  out.push(gradFrom([600, 700, 800, 900, 950], '--t-btn-from'));
  out.push(rule(classes('via', ['emerald'], [300, 400, 500, 900, 950], { ops: [...TINT_OPS, ...SOLID_OPS] }),
    `--tw-gradient-stops: var(--tw-gradient-from), ${t.sectionGradTo} var(--tw-gradient-via-position), var(--tw-gradient-to) !important;`));
  out.push(rule(classes('to', ['emerald'], [300, 400, 500], { ops: [...TINT_OPS, ...SOLID_OPS], hover: true }),
    '--tw-gradient-to: var(--t-accent-to) var(--tw-gradient-to-position) !important;'));
  out.push(rule(classes('to', ['emerald'], [600, 700, 800, 900, 950], { ops: [...TINT_OPS, ...SOLID_OPS], hover: true }),
    '--tw-gradient-to: var(--t-btn-to) var(--tw-gradient-to-position) !important;'));

  return out.filter(Boolean).join('\n  ');
};

export { buildBridge, HUE_RGB, ACCENT_OF, NEUTRAL_HUES, ACCENT_HUES, TINT_OPS, TEXT_OPS, SOLID_OPS };
