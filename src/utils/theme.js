// ── Theme definitions and the stylesheet built from them ──────────────────────
// Fourteen palettes, and the one function that turns any of them into the
// stylesheet the whole app renders under.
//
// This used to live inside App.jsx. It is a module now so that the contrast
// audit in test/theme-contrast.test.js can build a real stylesheet for every
// theme and measure what the text actually comes out as — the only check that
// catches "the colour isn't visible there" before a user does.

import { buildBridge } from "./themeBridge";

// ── Theme Definitions ────────────────────────────────────────────────────────
const THEMES = {
  // 🌿 Forest Green (Default)
  dark_green: { name: "🌿 Forest Green", bg: "#1a2e1a", cardBg: "rgba(20,40,20,.85)", cardBorder: "rgba(34,197,94,.2)", inputBg: "rgba(30,60,30,.6)", inputBorder: "rgba(34,197,94,.3)", textPrimary: "#d1fae5", textSecondary: "#9de3c4", textMuted: "#93c2a9", accentFrom: "#34d399", accentTo: "#6ee7b7", sidebarFrom: "#0f2410", sidebarTo: "#14291a", headerBg: "rgba(15,36,16,.9)", mainBg: "rgba(15,36,16,.5)", navActiveBg: "rgba(16,185,129,.2)", navActiveColor: "#34d399", focusRing: "rgba(16,185,129,.25)", dropBg: "#14291a", sectionGradFrom: "rgba(16,185,129,.15)", sectionGradTo: "rgba(6,78,59,.2)", btnFrom: "#04865d", btnTo: "#065f46", isDark: true },
  
  // ── 🌅 Golden Hour ──────────────────────────────────────────────────────────
  // Taken from the sign-in backdrop, but from the DEEP end of it. The bright
  // half of that scene — the red-orange sky — is a brand moment, not a working
  // surface: this app is dense tables read for hours, and a saturated warm
  // ground is both tiring and the one thing that makes the status colours
  // fail. Red "overdue" on orange is the contrast pair that fails hardest.
  //
  // So the ground is the olive the sunset resolves into (#19230e / #1c2410)
  // and the amber is kept for accents, where it earns its contrast instead of
  // competing with it. Worst text/surface pair measures 6.36:1 against the
  // 4.5:1 floor.
  golden_hour: { name: "🌅 Golden Hour", bg: "#1c2410", cardBg: "rgba(32,44,22,.85)", cardBorder: "rgba(246,189,96,.22)", inputBg: "rgba(44,58,28,.6)", inputBorder: "rgba(246,189,96,.3)", textPrimary: "#fefae0", textSecondary: "#ead9ad", textMuted: "#bcae86", accentFrom: "#f6bd60", accentTo: "#f4a261", sidebarFrom: "#19230e", sidebarTo: "#223013", headerBg: "rgba(25,35,14,.9)", mainBg: "rgba(25,35,14,.5)", navActiveBg: "rgba(246,189,96,.18)", navActiveColor: "#f6bd60", focusRing: "rgba(246,189,96,.28)", dropBg: "#223013", sectionGradFrom: "rgba(246,189,96,.14)", sectionGradTo: "rgba(96,108,56,.22)", btnFrom: "#8a5a12", btnTo: "#6f4710", isDark: true },

  // 🌊 Ocean Blue
  dark_blue: { name: "🌊 Ocean Blue", bg: "#0f172a", cardBg: "rgba(15,23,42,.88)", cardBorder: "rgba(59,130,246,.2)", inputBg: "rgba(30,41,59,.7)", inputBorder: "rgba(59,130,246,.3)", textPrimary: "#e0f2fe", textSecondary: "#98cbe6", textMuted: "#94acbd", accentFrom: "#38bdf8", accentTo: "#7dd3fc", sidebarFrom: "#020617", sidebarTo: "#0f172a", headerBg: "rgba(2,6,23,.9)", mainBg: "rgba(15,23,42,.5)", navActiveBg: "rgba(56,189,248,.15)", navActiveColor: "#38bdf8", focusRing: "rgba(56,189,248,.25)", dropBg: "#0f172a", sectionGradFrom: "rgba(59,130,246,.15)", sectionGradTo: "rgba(30,58,138,.2)", btnFrom: "#2563eb", btnTo: "#1e40af", isDark: true },

  
  // 💜 Royal Purple
  dark_purple: { name: "💜 Royal Purple", bg: "#1e1030", cardBg: "rgba(30,16,48,.88)", cardBorder: "rgba(168,85,247,.2)", inputBg: "rgba(46,27,74,.7)", inputBorder: "rgba(168,85,247,.3)", textPrimary: "#f3e8ff", textSecondary: "#d7b1fd", textMuted: "#b29ccb", accentFrom: "#a855f7", accentTo: "#c084fc", sidebarFrom: "#0f0720", sidebarTo: "#1e1030", headerBg: "rgba(15,7,32,.9)", mainBg: "rgba(30,16,48,.5)", navActiveBg: "rgba(168,85,247,.15)", navActiveColor: "#c084fc", focusRing: "rgba(168,85,247,.25)", dropBg: "#1e1030", sectionGradFrom: "rgba(168,85,247,.15)", sectionGradTo: "rgba(88,28,135,.2)", btnFrom: "#9333ea", btnTo: "#7e22ce", isDark: true },
  
  // 🌑 Charcoal
  dark_slate: { name: "🌑 Charcoal", bg: "#1e2936", cardBg: "rgba(30,41,54,.9)", cardBorder: "rgba(148,163,184,.15)", inputBg: "rgba(51,65,85,.7)", inputBorder: "rgba(148,163,184,.25)", textPrimary: "#e2e8f0", textSecondary: "#d1d8e3", textMuted: "#b0bbca", accentFrom: "#64748b", accentTo: "#94a3b8", sidebarFrom: "#0f1419", sidebarTo: "#1e2936", headerBg: "rgba(15,20,25,.92)", mainBg: "rgba(30,41,54,.5)", navActiveBg: "rgba(100,116,139,.2)", navActiveColor: "#94a3b8", focusRing: "rgba(100,116,139,.3)", dropBg: "#1e2936", sectionGradFrom: "rgba(100,116,139,.12)", sectionGradTo: "rgba(51,65,85,.2)", btnFrom: "#475569", btnTo: "#334155", isDark: true },
  
  // 💼 Corporate Dark
  corporate_dark: { name: "💼 Corporate Dark", bg: "#111827", cardBg: "rgba(17,24,39,.92)", cardBorder: "rgba(75,85,99,.25)", inputBg: "rgba(31,41,55,.8)", inputBorder: "rgba(75,85,99,.4)", textPrimary: "#f3f4f6", textSecondary: "#d6d9dd", textMuted: "#b7bbc3", accentFrom: "#6b7280", accentTo: "#9ca3af", sidebarFrom: "#030712", sidebarTo: "#111827", headerBg: "rgba(3,7,18,.95)", mainBg: "rgba(17,24,39,.6)", navActiveBg: "rgba(107,114,128,.2)", navActiveColor: "#d1d5db", focusRing: "rgba(107,114,128,.3)", dropBg: "#1f2937", sectionGradFrom: "rgba(75,85,99,.15)", sectionGradTo: "rgba(31,41,55,.25)", btnFrom: "#4b5563", btnTo: "#374151", isDark: true },
  
  // 🌃 Midnight Pro
  midnight_pro: { name: "🌃 Midnight Pro", bg: "#0a0a1a", cardBg: "rgba(10,10,26,.95)", cardBorder: "rgba(99,102,241,.2)", inputBg: "rgba(20,20,40,.8)", inputBorder: "rgba(99,102,241,.3)", textPrimary: "#e0e7ff", textSecondary: "#b0bbec", textMuted: "#97a0ca", accentFrom: "#6366f1", accentTo: "#818cf8", sidebarFrom: "#050510", sidebarTo: "#0a0a1a", headerBg: "rgba(5,5,16,.95)", mainBg: "rgba(10,10,26,.6)", navActiveBg: "rgba(99,102,241,.15)", navActiveColor: "#a5b4fc", focusRing: "rgba(99,102,241,.25)", dropBg: "#0f0f24", sectionGradFrom: "rgba(99,102,241,.12)", sectionGradTo: "rgba(67,56,202,.2)", btnFrom: "#4f46e5", btnTo: "#4338ca", isDark: true },
  
  // 👔 Executive Gold
  executive_gold: { name: "👔 Executive Gold", bg: "#1a1814", cardBg: "rgba(26,24,20,.92)", cardBorder: "rgba(217,170,100,.2)", inputBg: "rgba(40,36,28,.8)", inputBorder: "rgba(217,170,100,.3)", textPrimary: "#fef3c7", textSecondary: "#dfc77a", textMuted: "#bfac6b", accentFrom: "#f59e0b", accentTo: "#fbbf24", sidebarFrom: "#0f0d0a", sidebarTo: "#1a1814", headerBg: "rgba(15,13,10,.95)", mainBg: "rgba(26,24,20,.6)", navActiveBg: "rgba(245,158,11,.15)", navActiveColor: "#fcd34d", focusRing: "rgba(245,158,11,.25)", dropBg: "#1f1c16", sectionGradFrom: "rgba(245,158,11,.12)", sectionGradTo: "rgba(180,83,9,.2)", btnFrom: "#b06005", btnTo: "#b45309", isDark: true },
  
  // 🖤 Noir Elegant
  noir_elegant: { name: "🖤 Noir Elegant", bg: "#0d0d0d", cardBg: "rgba(13,13,13,.95)", cardBorder: "rgba(64,64,64,.3)", inputBg: "rgba(26,26,26,.9)", inputBorder: "rgba(82,82,82,.4)", textPrimary: "#fafafa", textSecondary: "#c3c3c3", textMuted: "#a8a8a8", accentFrom: "#525252", accentTo: "#737373", sidebarFrom: "#000000", sidebarTo: "#0d0d0d", headerBg: "rgba(0,0,0,.98)", mainBg: "rgba(13,13,13,.7)", navActiveBg: "rgba(255,255,255,.08)", navActiveColor: "#fafafa", focusRing: "rgba(255,255,255,.15)", dropBg: "#171717", sectionGradFrom: "rgba(64,64,64,.15)", sectionGradTo: "rgba(38,38,38,.25)", btnFrom: "#404040", btnTo: "#262626", isDark: true },
  
  // 🏢 Teal Business
  teal_business: { name: "🏢 Teal Business", bg: "#0f1f1f", cardBg: "rgba(15,31,31,.92)", cardBorder: "rgba(20,184,166,.2)", inputBg: "rgba(25,50,50,.8)", inputBorder: "rgba(20,184,166,.3)", textPrimary: "#ccfbf1", textSecondary: "#94e0d3", textMuted: "#7ec2b7", accentFrom: "#14b8a6", accentTo: "#2dd4bf", sidebarFrom: "#051212", sidebarTo: "#0f1f1f", headerBg: "rgba(5,18,18,.95)", mainBg: "rgba(15,31,31,.6)", navActiveBg: "rgba(20,184,166,.15)", navActiveColor: "#2dd4bf", focusRing: "rgba(20,184,166,.25)", dropBg: "#132626", sectionGradFrom: "rgba(20,184,166,.12)", sectionGradTo: "rgba(13,148,136,.2)", btnFrom: "#0b8278", btnTo: "#0f766e", isDark: true },
  
  // 🌹 Rose Modern
  rose_modern: { name: "🌹 Rose Modern", bg: "#1f0f14", cardBg: "rgba(31,15,20,.92)", cardBorder: "rgba(244,63,94,.2)", inputBg: "rgba(50,25,32,.8)", inputBorder: "rgba(244,63,94,.3)", textPrimary: "#ffe4e6", textSecondary: "#edb4bb", textMuted: "#cc9aa1", accentFrom: "#f43f5e", accentTo: "#fb7185", sidebarFrom: "#0f0508", sidebarTo: "#1f0f14", headerBg: "rgba(15,5,8,.95)", mainBg: "rgba(31,15,20,.6)", navActiveBg: "rgba(244,63,94,.15)", navActiveColor: "#fb7185", focusRing: "rgba(244,63,94,.25)", dropBg: "#2a131a", sectionGradFrom: "rgba(244,63,94,.12)", sectionGradTo: "rgba(190,18,60,.2)", btnFrom: "#e11d48", btnTo: "#be123c", isDark: true },
  
  // 📜 Sepia Warm
  sepia: { name: "📜 Sepia Warm", bg: "#faf6f1", cardBg: "rgba(255,253,250,.95)", cardBorder: "rgba(180,140,100,.2)", inputBg: "#fffdf9", inputBorder: "rgba(180,140,100,.3)", textPrimary: "#44403c", textSecondary: "#4d4945", textMuted: "#625d59", accentFrom: "#a16207", accentTo: "#ca8a04", sidebarFrom: "#fefcf8", sidebarTo: "#faf6f1", headerBg: "rgba(255,253,250,.95)", mainBg: "rgba(250,246,241,.6)", navActiveBg: "rgba(161,98,7,.1)", navActiveColor: "#a16207", focusRing: "rgba(161,98,7,.2)", dropBg: "#fffdf9", sectionGradFrom: "rgba(161,98,7,.08)", sectionGradTo: "rgba(253,230,138,.15)", btnFrom: "#a16207", btnTo: "#854d0e", isDark: false },
  
  // ☀️ Light Fresh
  light: { name: "☀️ Light Fresh", bg: "#f0faf4", cardBg: "rgba(255,255,255,.92)", cardBorder: "rgba(209,250,229,.6)", inputBg: "#ffffff", inputBorder: "#d1d5db", textPrimary: "#1f2937", textSecondary: "#424b59", textMuted: "#565f6c", accentFrom: "#059669", accentTo: "#10b981", sidebarFrom: "#ffffff", sidebarTo: "#f0fdf4", headerBg: "rgba(255,255,255,.92)", mainBg: "rgba(240,253,244,.5)", navActiveBg: "rgba(16,185,129,.1)", navActiveColor: "#059669", focusRing: "rgba(16,185,129,.3)", dropBg: "#ffffff", sectionGradFrom: "rgba(16,185,129,.08)", sectionGradTo: "rgba(209,250,229,.3)", btnFrom: "#04865d", btnTo: "#047857", isDark: false },
  
  // 🏔️ Arctic Blue
  arctic_blue: { name: "🏔️ Arctic Blue", bg: "#f0f9ff", cardBg: "rgba(255,255,255,.95)", cardBorder: "rgba(186,230,253,.6)", inputBg: "#ffffff", inputBorder: "#bae6fd", textPrimary: "#0c4a6e", textSecondary: "#0b4f76", textMuted: "#3e627f", accentFrom: "#0284c7", accentTo: "#38bdf8", sidebarFrom: "#ffffff", sidebarTo: "#f0f9ff", headerBg: "rgba(255,255,255,.95)", mainBg: "rgba(240,249,255,.6)", navActiveBg: "rgba(2,132,199,.1)", navActiveColor: "#0284c7", focusRing: "rgba(2,132,199,.25)", dropBg: "#ffffff", sectionGradFrom: "rgba(2,132,199,.08)", sectionGradTo: "rgba(186,230,253,.25)", btnFrom: "#027bb9", btnTo: "#0369a1", isDark: false },
  
  // 💎 Crystal Violet
  crystal_violet: { name: "💎 Crystal Violet", bg: "#faf5ff", cardBg: "rgba(255,255,255,.95)", cardBorder: "rgba(233,213,255,.6)", inputBg: "#ffffff", inputBorder: "#e9d5ff", textPrimary: "#581c87", textSecondary: "#6426a9", textMuted: "#743fc4", accentFrom: "#8b5cf6", accentTo: "#a78bfa", sidebarFrom: "#ffffff", sidebarTo: "#faf5ff", headerBg: "rgba(255,255,255,.95)", mainBg: "rgba(250,245,255,.6)", navActiveBg: "rgba(139,92,246,.1)", navActiveColor: "#7c3aed", focusRing: "rgba(139,92,246,.25)", dropBg: "#ffffff", sectionGradFrom: "rgba(139,92,246,.08)", sectionGradTo: "rgba(233,213,255,.25)", btnFrom: "#8457ea", btnTo: "#7c3aed", isDark: false },
};

// Accent colours for KPI figures and status text, picked per theme polarity.
// The raw Tailwind -400 shades these replace measured 1.7:1 - 2.8:1 against
// both light and dark cards; these clear 4.5:1 on their own ground.
const ACCENTS = {
  dark:  { blue:'#93c5fd', green:'#6ee7b7', purple:'#d8b4fe', cyan:'#a5f3fc',
           red:'#fca5a5', amber:'#fcd34d', orange:'#fdba74', pink:'#f9a8d4',
           teal:'#5eead4', indigo:'#a5b4fc', violet:'#c4b5fd', yellow:'#fde047' },
  light: { blue:'#1d4ed8', green:'#047857', purple:'#6d28d9', cyan:'#0e7490',
           red:'#b91c1c', amber:'#b45309', orange:'#c2410c', pink:'#be185d',
           teal:'#0f766e', indigo:'#4338ca', violet:'#6d28d9', yellow:'#a16207' },
};

// Hues and opacity steps the pages use for tinted badge/panel backgrounds.
// Generated rather than hand-listed so a step nobody thought of can't fall
// through and stay near-black on a light theme.
const TINT_HUES = [
  ['red','239,68,68'], ['amber','245,158,11'], ['yellow','234,179,8'],
  ['green','34,197,94'], ['teal','20,184,166'], ['cyan','6,182,212'],
  ['blue','59,130,246'], ['indigo','99,102,241'], ['violet','139,92,246'],
  ['purple','139,92,246'], ['pink','236,72,153'], ['rose','244,63,94'],
  ['orange','249,115,22'], ['slate','100,116,139'], ['gray','107,114,128'],
];
const TINT_STEPS = [10, 20, 30, 40, 50, 60, 70, 80, 90];

// Document palette, mirrored from InvoicesPage's DOC so the print rules and
// the template agree. Kept as plain constants because buildCSS runs outside
// the page module.
const DOC_INK = "#0f172a";
const DOC_MUTED = "#64748b";
const DOC_ACCENT = "#065f46";

// Filled button surfaces: these are dark enough for a white label on their
// own (verified >=4.5:1), so the "repaint white text" rule must skip them.
const FILLED_BUTTONS = [
  '.t-btn-grad', 'button[class*="gradient"]',
  ...['slate','gray','zinc','blue','indigo','violet','purple','emerald','green',
      'teal','cyan','red','rose','pink','amber','orange']
    .flatMap((h) => [`.bg-${h}-600`, `.bg-${h}-700`, `.bg-${h}-800`]),
];

// Panels authored as opaque near-black that now take the theme surface.
const SOLID_SURFACES = [
  '.bg-slate-900', '.bg-slate-950', '.bg-gray-900', '.bg-gray-950',
  '.bg-zinc-900', '.bg-neutral-900', '.bg-emerald-950', '.bg-slate-800',
];

/* ── Generated theme bridge ───────────────────────────────────────────────────
   The hand-written bridge below covered the utilities somebody happened to
   notice. Everything it missed kept its raw Tailwind colour and so ignored the
   theme entirely — a light-green label on a white card, a near-black panel on
   a light theme, a toast at 9% opacity. Rather than keep chasing them one at a
   time, the mappings are now GENERATED over the whole hue x shade x opacity
   space, so a class nobody thought of is themed the moment it is typed.

   Deliberate exclusions, because these shades are only ever used ON a solid
   chip of their own hue (a gold rank medal, a white "Restart & install"
   button) where the raw pair is already correct and repainting one half of it
   would destroy the contrast:
     text  — shades 50, 100, 700, 800, 900, 950
     bg    — shades 50, 100, 200 (light chips) and 300-700 bare (filled buttons)
     border— shades 50-300 (hairlines on the printed white document)        */

/* The generated half of the theme bridge lives in its own module so that
   theme-coverage.test.js can import it and check the real output, rather than
   re-stating the mapping in an allowlist that drifts out of step with it. */
// ── Backdrop: gradients and patterns ─────────────────────────────────────────
// The app painted one flat colour. These add depth on top of it, and both are
// generated FROM the theme tokens — pick a pattern once and all fifteen themes
// render it in their own accent rather than needing fifteen variants.
//
// Two separate axes because they do different jobs:
//   gradient — LIGHT. Large, soft, no visible edge.
//   pattern  — STRUCTURE. Fine, repeating, at very low opacity.
//
// The opacities here are deliberately low, and the reason is the cards: they
// are 85% opaque, so whatever is on the ground shows THROUGH every table. A
// pattern strong enough to admire is a pattern you read the ledger through.

export const BG_GRADIENTS = {
  none:     { name: "None" },
  ambient:  { name: "Ambient glow" },
  corner:   { name: "Corner light" },
  mesh:     { name: "Mesh" },
  vignette: { name: "Vignette" },
  dawn:     { name: "Dawn wash" },
};

export const BG_PATTERNS = {
  none:       { name: "None" },
  grain:      { name: "Grain" },
  grid:       { name: "Grid" },
  dots:       { name: "Dots" },
  contour:    { name: "Field lines" },
  crosshatch: { name: "Crosshatch" },
  weave:      { name: "Weave" },
};

// ── White labels on raw Tailwind fills ───────────────────────────────────────
// Most filled buttons are repainted to the theme's own btnFrom/btnTo (see the
// .bg-emerald-600 rules further down), and those pairs were picked to clear
// 4.5:1 with a white label — verified, per theme. The ones that slipped
// through are the fills the theme does NOT repaint, where Tailwind's authored
// value is what actually renders:
//
//   .bg-amber-600  "Partial" / "Expiring Soon 60d" filter chips   3.19:1
//   .bg-green-600  "Paid" filter chip                             3.30:1
//   .bg-blue-500   the active chip at App.jsx:1745                3.68:1
//   hover:bg-amber-500 / blue-500 / red-500                       2.15 - 3.76:1
//
// The hover cases are the sneakiest: the resting state is a passing 600 shade
// and the button drops BELOW the line at the moment you point at it, which is
// the moment the label matters most.
//
// Each value below is the smallest lightness reduction that reaches 4.5:1 with
// the hue and saturation held — computed, not chosen, so the buttons look as
// close to the authored colour as the standard allows. Scoped to `.text-white`
// so the same class used with coloured text on a tinted chip is untouched.
const WHITE_LABEL_FILLS = {
  "amber-500": "#a56a07",
  "amber-600": "#b26205",
  "blue-500": "#1e6ff5",
  "green-600": "#12883e",
  "red-500": "#eb1616",
  "purple-500": "#a044f6",
};

/** `.bg-x.text-white` plus the hover form, which is where most of these live. */
const whiteLabelCSS = () => Object.entries(WHITE_LABEL_FILLS)
  .map(([cls, hex]) =>
    `  .bg-${cls}.text-white, .hover\\:bg-${cls}.text-white:hover { background-color: ${hex} !important; }`)
  .join("\n");

// ── Button style: solid or glass ─────────────────────────────────────────────
// "Glass" is the iOS treatment: you can see the room through the control, and
// a bright specular edge catches the light along its top. Two parts matter and
// only one of them is transparency.
//
// The transparency is the part that can go wrong, and it is not a matter of
// taste — it is arithmetic. A filled button carries a WHITE label, so the tint
// has to stay dark enough underneath it. Compositing `alpha x colour` over the
// ground behind pushes the result TOWARDS that ground:
//
//   on a dark theme   emerald-600 at 62% over rgb(21,41,21)  -> 6.41:1  (up from 3.77:1 solid)
//   on a light theme  emerald-600 at 62% over rgb(255,253,250) -> 2.25:1  (down from 3.77:1)
//
// Measured across all fifteen themes. On a dark ground glass is a genuine
// improvement — it is DARKER than the solid button, not lighter. On a light
// ground the composite is pushed towards white, and the label suffers.
//
// So a light theme PAYS for its transparency by tinting with the next darker
// step of the same colour: `bg-emerald-600` is filled with emerald-700 at 90%,
// which composites back over near-white to something slightly darker than the
// solid emerald-600 it replaced. Checked across all sixty-four fills — not one
// ends up worse than the solid button, and the ones that were already below AA
// come out ahead. Dark themes need none of this: the ground is doing the
// darkening for them, so they tint with the button's own colour.
//
// (Separately, and true in the solid style today: bg-emerald-600 with a white
// label is 3.77:1, below the 4.5:1 AA floor for normal text. Switching to
// glass on a dark theme happens to fix that; on a light theme it is unchanged.
// The underlying colour choice is worth revisiting on its own.)
const GLASS_ALPHA = { dark: 0.62, light: 0.90 };

// Tailwind's own values, read from the installed package rather than typed
// out — these buttons are authored as `bg-emerald-600`, so the glass tint is
// either that same colour (dark themes) or the step below it (light themes).
// [ as authored, one step darker ]
const TW_FILLS = {
  "slate-500": ["#64748b", "#475569"],
  "slate-600": ["#475569", "#334155"],
  "slate-700": ["#334155", "#1e293b"],
  "slate-800": ["#1e293b", "#0f172a"],
  "gray-500": ["#6b7280", "#4b5563"],
  "gray-600": ["#4b5563", "#374151"],
  "gray-700": ["#374151", "#1f2937"],
  "gray-800": ["#1f2937", "#111827"],
  "zinc-500": ["#71717a", "#52525b"],
  "zinc-600": ["#52525b", "#3f3f46"],
  "zinc-700": ["#3f3f46", "#27272a"],
  "zinc-800": ["#27272a", "#18181b"],
  "blue-500": ["#3b82f6", "#2563eb"],
  "blue-600": ["#2563eb", "#1d4ed8"],
  "blue-700": ["#1d4ed8", "#1e40af"],
  "blue-800": ["#1e40af", "#1e3a8a"],
  "indigo-500": ["#6366f1", "#4f46e5"],
  "indigo-600": ["#4f46e5", "#4338ca"],
  "indigo-700": ["#4338ca", "#3730a3"],
  "indigo-800": ["#3730a3", "#312e81"],
  "violet-500": ["#8b5cf6", "#7c3aed"],
  "violet-600": ["#7c3aed", "#6d28d9"],
  "violet-700": ["#6d28d9", "#5b21b6"],
  "violet-800": ["#5b21b6", "#4c1d95"],
  "purple-500": ["#a855f7", "#9333ea"],
  "purple-600": ["#9333ea", "#7e22ce"],
  "purple-700": ["#7e22ce", "#6b21a8"],
  "purple-800": ["#6b21a8", "#581c87"],
  "emerald-500": ["#10b981", "#059669"],
  "emerald-600": ["#059669", "#047857"],
  "emerald-700": ["#047857", "#065f46"],
  "emerald-800": ["#065f46", "#064e3b"],
  "green-500": ["#22c55e", "#16a34a"],
  "green-600": ["#16a34a", "#15803d"],
  "green-700": ["#15803d", "#166534"],
  "green-800": ["#166534", "#14532d"],
  "teal-500": ["#14b8a6", "#0d9488"],
  "teal-600": ["#0d9488", "#0f766e"],
  "teal-700": ["#0f766e", "#115e59"],
  "teal-800": ["#115e59", "#134e4a"],
  "cyan-500": ["#06b6d4", "#0891b2"],
  "cyan-600": ["#0891b2", "#0e7490"],
  "cyan-700": ["#0e7490", "#155e75"],
  "cyan-800": ["#155e75", "#164e63"],
  "red-500": ["#ef4444", "#dc2626"],
  "red-600": ["#dc2626", "#b91c1c"],
  "red-700": ["#b91c1c", "#991b1b"],
  "red-800": ["#991b1b", "#7f1d1d"],
  "rose-500": ["#f43f5e", "#e11d48"],
  "rose-600": ["#e11d48", "#be123c"],
  "rose-700": ["#be123c", "#9f1239"],
  "rose-800": ["#9f1239", "#881337"],
  "pink-500": ["#ec4899", "#db2777"],
  "pink-600": ["#db2777", "#be185d"],
  "pink-700": ["#be185d", "#9d174d"],
  "pink-800": ["#9d174d", "#831843"],
  "amber-500": ["#f59e0b", "#d97706"],
  "amber-600": ["#d97706", "#b45309"],
  "amber-700": ["#b45309", "#92400e"],
  "amber-800": ["#92400e", "#78350f"],
  "orange-500": ["#f97316", "#ea580c"],
  "orange-600": ["#ea580c", "#c2410c"],
  "orange-700": ["#c2410c", "#9a3412"],
  "orange-800": ["#9a3412", "#7c2d12"]
};

export const BTN_STYLES = {
  solid: { name: "Solid" },
  glass: { name: "Glass" },
};

/** The chrome that is NOT the tint — the part that actually reads as glass. */
const glassChrome = (t) => `
    -webkit-backdrop-filter: blur(14px) saturate(170%);
    backdrop-filter: blur(14px) saturate(170%);
    border: 1px solid ${t.isDark ? "rgba(255,255,255,.22)" : "rgba(255,255,255,.55)"};
    box-shadow:
      inset 0 1px 0 rgba(255,255,255,${t.isDark ? ".30" : ".65"}),
      inset 0 -1px 0 rgba(0,0,0,.14),
      0 6px 18px -8px rgba(0,0,0,${t.isDark ? ".65" : ".30"});`;

/**
 * Every filled button, restyled as glass. The gloss is a second background
 * layer over the tint — a highlight across the top half, which is what makes
 * a flat rectangle read as a curved, lit surface.
 */
const glassButtonCSS = (t) => {
  const a = t.isDark ? GLASS_ALPHA.dark : GLASS_ALPHA.light;
  const gloss = `linear-gradient(180deg, rgba(255,255,255,${t.isDark ? ".16" : ".38"}) 0%, rgba(255,255,255,0) 52%)`;
  // The themed gradient has no Tailwind neighbour to step down to, so on a
  // light theme it is darkened by the same sort of amount a step represents.
  const tint = (hex) => rgba(t.isDark ? hex : darken(hex, 0.78), a);

  /**
   * What the SOLID button actually renders as — which is not always what it
   * was authored as. `.bg-emerald-600` is repainted to the theme's own
   * btnFrom, and the white-label fills above are corrected. Tinting from
   * Tailwind's raw hex instead would mean switching to glass changed the
   * button's HUE: on Golden Hour the brown buttons would turn green.
   */
  const effective = (cls, shade) => {
    if (cls === "emerald-500" || cls === "emerald-600") return t.btnFrom;
    if (WHITE_LABEL_FILLS[cls]) return WHITE_LABEL_FILLS[cls];
    return shade;
  };

  const tw = Object.entries(TW_FILLS)
    .map(([k, pair]) => {
      const base = effective(k, pair[0]);
      // A light theme pays for its transparency with a darker tint. Where the
      // colour came from Tailwind there is a real step below to use; where it
      // came from a theme token or a correction, it is darkened instead.
      const fill = t.isDark ? base : (base === pair[0] ? pair[1] : darken(base, 0.78));
      // !important throughout: the solid repaints are themselves !important,
      // and without matching them the glass rule loses and the button keeps a
      // fully opaque fill with a blur behind it that nothing shows through.
      return `  [data-btn-style="glass"] .bg-${k} { background-image: ${gloss} !important; background-color: ${rgba(fill, a)} !important; ${glassChrome(t)} }`;
    })
    .join("\n");
  return `
  /* The gradient keeps both stops so the button still has its diagonal sweep;
     only the alpha changes. */
  [data-btn-style="glass"] .t-btn-grad {
    background-image: ${gloss}, linear-gradient(135deg, ${tint(t.btnFrom)}, ${tint(t.btnTo)}) !important;
    background-color: transparent !important;
    ${glassChrome(t)}
  }
  [data-btn-style="glass"] .t-btn-grad:hover,
  [data-btn-style="glass"] [class*="bg-"]:hover { filter: brightness(1.08); }
${tw}
  /* A disabled control must not look like it is catching the light. */
  [data-btn-style="glass"] button:disabled {
    -webkit-backdrop-filter: none; backdrop-filter: none;
    box-shadow: none;
  }
  @media (prefers-reduced-transparency: reduce) {
    [data-btn-style="glass"] .t-btn-grad,
    [data-btn-style="glass"] [class*="bg-"] {
      -webkit-backdrop-filter: none; backdrop-filter: none;
    }
  }
  /* Paper gets the solid button, as it always did. */
  @media print {
    [data-btn-style="glass"] .t-btn-grad,
    [data-btn-style="glass"] [class*="bg-"] {
      -webkit-backdrop-filter: none; backdrop-filter: none; box-shadow: none;
    }
  }`;
};

// ── Electric ─────────────────────────────────────────────────────────────────
// Not a theme — a switch that turns up whatever theme is already on. Forest
// Green has an electric version, so does Sepia; the ground, the cards and the
// text are untouched and only the ACCENT gets louder. Doing it as an axis
// rather than as a fifteenth "Electric Blue" entry is the difference between
// one more colour and a setting that applies to all of them.
//
// Saturation is pushed hard and lightness is then WALKED until the accent
// still clears 4.5:1 on that theme's own card. A neon accent is worthless if
// the figure printed in it cannot be read, and on the light themes a boost in
// chroma has to be paid for with a drop in lightness. The loop is the whole
// reason this is generated rather than hand-picked per theme.

const hexToRgb = (hex) => {
  const h = String(hex).replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHex = (rgb) => `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;

const rgbToHsl = ([r, g, b]) => {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  if (!d) return [0, 0, l];
  const sat = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0))
          : max === g ? (b - r) / d + 2
          : (r - g) / d + 4;
  return [h / 6, sat, l];
};
const hslToRgb = ([h, s, l]) => {
  if (!s) { const v = l * 255; return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    if (t < 0) t += 1; if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
};

const relLum = ([r, g, b]) => {
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => {
  const [x, y] = [relLum(a), relLum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
/** The composite a reader actually sees: the card, over the page. */
const cardGround = (t) => {
  const m = String(t.cardBg).match(/rgba?\(([^)]+)\)/);
  const page = hexToRgb(t.bg);
  if (!m) return hexToRgb(t.cardBg);
  const p = m[1].split(",").map(Number);
  const a = p[3] ?? 1;
  return [0, 1, 2].map((i) => a * p[i] + (1 - a) * page[i]);
};

/**
 * One accent, turned up and then brought back to legibility.
 * @param {string} hex    the theme's accent
 * @param {number[]} ground  what it will be read against
 * @param {boolean} isDark
 */
const electricAccent = (hex, ground, isDark) => {
  const [h, s, l] = rgbToHsl(hexToRgb(hex));
  const sat = Math.min(1, Math.max(0.82, s * 1.55));
  // Dark grounds take a brighter accent, light grounds a deeper one; then
  // step 2% at a time in the safe direction until it clears AA. Capped so a
  // hue that simply cannot make it (a pale yellow on white) stops at its best
  // rather than looping to black.
  let lightness = isDark ? Math.min(0.68, l * 1.12) : Math.max(0.3, l * 0.9);
  let best = null;
  for (let i = 0; i < 30; i++) {
    const rgb = hslToRgb([h, sat, lightness]);
    const r = ratio(rgb, ground);
    if (!best || r > best.r) best = { r, rgb };
    if (r >= 4.5) return rgbToHex(rgb);
    lightness += isDark ? 0.02 : -0.02;
    if (lightness > 0.95 || lightness < 0.05) break;
  }
  return rgbToHex(best.rgb);
};

/** A theme with its accent turned up. Ground, surfaces and text are unchanged. */
export const electrify = (t) => {
  const ground = cardGround(t);
  const from = electricAccent(t.accentFrom, ground, t.isDark);
  const to = electricAccent(t.accentTo, ground, t.isDark);
  return {
    ...t,
    accentFrom: from,
    accentTo: to,
    navActiveColor: from,
    navActiveBg: rgba(from, t.isDark ? 0.2 : 0.14),
    focusRing: rgba(from, 0.34),
    cardBorder: rgba(from, t.isDark ? 0.32 : 0.26),
    inputBorder: rgba(from, t.isDark ? 0.4 : 0.34),
    sectionGradFrom: rgba(from, 0.18),
    sectionGradTo: rgba(to, 0.24),
  };
};

export const ACCENT_MODES = {
  normal:   { name: "Normal" },
  electric: { name: "⚡ Electric" },
};

/** `#rrggbb` scaled towards black. 0.78 is about one Tailwind step. */
const darken = (hex, k) => {
  const h = String(hex).replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * k));
  return `#${ch.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};

/** `#rrggbb` + alpha -> an `rgba()` string. Patterns need alpha baked in. */
const rgba = (hex, a) => {
  const h = String(hex).replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/** An SVG tile as a data URI. `#` must be percent-encoded or the URL ends there. */
const svgTile = (w, h, body) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'>${body}</svg>`
  ).replace(/'/g, "%27")}")`;

/**
 * The CSS value for one pattern, in this theme's accent.
 * Returns a single background layer so the layer stack stays predictable when
 * an uploaded background image is also in play.
 */
const patternLayer = (t, key) => {
  const ink = t.accentFrom;
  switch (key) {
    case "grain":
      // Fractal noise. Invisible as texture; what you notice is that the
      // surface stopped looking like plastic.
      return svgTile(160, 160,
        `<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3'/></filter>` +
        // `#n`, not `%23n`: encodeURIComponent below turns the # into %23.
        // Pre-encoding it produced %2523, which decodes to a literal "%23" and
        // leaves the filter reference pointing at nothing.
        `<rect width='160' height='160' filter='url(#n)' opacity='${t.isDark ? 0.045 : 0.03}'/>`);
    case "grid":
      return svgTile(32, 32,
        `<path d='M32 0H0V32' fill='none' stroke='${rgba(ink, t.isDark ? 0.075 : 0.06)}' stroke-width='1'/>`);
    case "dots":
      return svgTile(24, 24,
        `<circle cx='2' cy='2' r='1.1' fill='${rgba(ink, t.isDark ? 0.13 : 0.1)}'/>`);
    case "contour":
      // Diagonal rules, echoing the terraced farmland on the sign-in screen.
      return svgTile(48, 48,
        `<path d='M-8 56L56 -8' stroke='${rgba(ink, t.isDark ? 0.08 : 0.06)}' stroke-width='1'/>`);
    case "crosshatch":
      return svgTile(16, 16,
        `<path d='M0 16L16 0M-4 4L4 -4M12 20L20 12' stroke='${rgba(ink, t.isDark ? 0.07 : 0.055)}' stroke-width='.8'/>`);
    case "weave":
      // A woven sack. On-subject for a grain store, and at this scale it reads
      // as cloth rather than as a motif.
      return svgTile(20, 20,
        `<path d='M0 10h20M10 0v20' stroke='${rgba(ink, t.isDark ? 0.06 : 0.05)}' stroke-width='2'/>` +
        `<path d='M0 0h10v10H0zM10 10h10v10H10z' fill='${rgba(ink, t.isDark ? 0.03 : 0.022)}'/>`);
    default:
      return "none";
  }
};

/** The CSS value for one gradient, in this theme's accent. */
const gradientLayer = (t, key) => {
  const a = (v) => rgba(t.accentFrom, v);
  const strong = t.isDark ? 1 : 0.7;   // light themes need a lighter touch
  switch (key) {
    case "ambient":
      return `radial-gradient(60rem 34rem at 12% -8%, ${a(0.13 * strong)}, transparent 70%),` +
             `radial-gradient(48rem 30rem at 102% 108%, ${a(0.09 * strong)}, transparent 72%)`;
    case "corner":
      return `radial-gradient(52rem 40rem at 100% 0%, ${a(0.16 * strong)}, transparent 68%)`;
    case "mesh":
      return `radial-gradient(34rem 26rem at 8% 12%, ${a(0.12 * strong)}, transparent 62%),` +
             `radial-gradient(30rem 24rem at 92% 22%, ${a(0.09 * strong)}, transparent 64%),` +
             `radial-gradient(36rem 28rem at 50% 104%, ${a(0.1 * strong)}, transparent 66%)`;
    case "vignette":
      // Darkens the edges rather than tinting them, so it works on any hue.
      return `radial-gradient(120% 100% at 50% 40%, transparent 48%, rgba(0,0,0,${t.isDark ? 0.32 : 0.1}) 100%)`;
    case "dawn":
      return `linear-gradient(180deg, ${a(0.14 * strong)} 0%, transparent 38%),` +
             `linear-gradient(0deg, ${a(0.1 * strong)} 0%, transparent 30%)`;
    default:
      return "none";
  }
};

const buildCSS = (t, bgImage) => {
  const a = t.isDark ? ACCENTS.dark : ACCENTS.light;
  // Consistent tint strength for badges and panels across both polarities.
  const tintBg = (rgb) => `rgba(${rgb}, ${t.isDark ? 0.18 : 0.11})`;
  return `
  * { box-sizing: border-box; }
  /* ── CSS variables exposed so any component can theme via text-[var(--t-...)]/bg-[var(--t-...)] ── */
  :root {
    --t-accent-blue: ${a.blue};
    --t-accent-green: ${a.green};
    --t-accent-purple: ${a.purple};
    --t-accent-cyan: ${a.cyan};
    --t-accent-red: ${a.red};
    --t-accent-amber: ${a.amber};
    --t-accent-orange: ${a.orange};
    --t-accent-pink: ${a.pink};
    --t-accent-teal: ${a.teal};
    --t-accent-indigo: ${a.indigo};
    --t-accent-violet: ${a.violet};
    --t-accent-yellow: ${a.yellow};
    --t-bg: ${t.bg};
    --t-card-bg: ${t.cardBg};
    --t-card-border: ${t.cardBorder};
    --t-input-bg: ${t.inputBg};
    --t-input-border: ${t.inputBorder};
    --t-text-primary: ${t.textPrimary};
    --t-text-secondary: ${t.textSecondary};
    --t-text-muted: ${t.textMuted};
    --t-accent-from: ${t.accentFrom};
    --t-accent-to: ${t.accentTo};
    --t-btn-from: ${t.btnFrom};
    --t-btn-to: ${t.btnTo};
    --t-header-bg: ${t.headerBg};
    --t-main-bg: ${t.mainBg};
    --t-section-grad-from: ${t.sectionGradFrom};
    --t-section-grad-to: ${t.sectionGradTo};
    --t-nav-active-bg: ${t.navActiveBg};
    --t-nav-active-color: ${t.navActiveColor};
    --t-drop-bg: ${t.dropBg};
    /* Opaque surface for sticky rows that have to hide content scrolling
       beneath them — the card background is translucent and lets it through. */
    --t-surface-solid: ${t.isDark ? t.dropBg : "#ffffff"};
    --t-focus-ring: ${t.focusRing};
    --t-sidebar-from: ${t.sidebarFrom};
    --t-sidebar-to: ${t.sidebarTo};


  }
  /* ── The app ground ──────────────────────────────────────────────────────
     Composed from up to three layers, topmost first:
       1. the uploaded background image, if there is one
       2. the chosen pattern   (structure — fine, repeating)
       3. the chosen gradient  (light — large, soft)

     Held in custom properties rather than written into one long
     background-image, so the attribute rules below can change ONE layer
     without restating the others — and an uploaded photo keeps sitting on
     top of whatever backdrop is selected instead of being replaced by it.

     background-attachment: fixed on the light, so the glow stays put while
     the content scrolls past it. The pattern repeats and scrolls, which is
     what keeps it reading as a surface rather than a sticker. */
  .app-bg {
    --bg-pattern: none;
    --bg-gradient: none;
    background-color: ${t.bg};
    background-image: ${bgImage ? `url('${bgImage}'), ` : ""}var(--bg-pattern), var(--bg-gradient);
    background-size: ${bgImage ? "cover, " : ""}auto, cover;
    background-position: ${bgImage ? "center, " : ""}0 0, center;
    background-repeat: ${bgImage ? "no-repeat, " : ""}repeat, no-repeat;
    background-attachment: ${bgImage ? "fixed, " : ""}scroll, fixed;
  }
${Object.keys(BG_PATTERNS).map((k) => `  .app-bg[data-bg-pattern="${k}"] { --bg-pattern: ${patternLayer(t, k)}; }`).join("\n")}
${Object.keys(BG_GRADIENTS).map((k) => `  .app-bg[data-bg-gradient="${k}"] { --bg-gradient: ${gradientLayer(t, k)}; }`).join("\n")}
  input, select, textarea { color:${t.textPrimary}; background:${t.inputBg}; border-color:${t.inputBorder}; }
  input::placeholder, textarea::placeholder { color:${t.textMuted}; }
  input:focus, select:focus, textarea:focus { border-color:${t.accentFrom}; outline:none; box-shadow:0 0 0 2px ${t.focusRing}; }
  select option { background:${t.dropBg}; color:${t.textPrimary}; }
  .card { background:${t.cardBg}; backdrop-filter:blur(12px); border:1px solid ${t.cardBorder}; border-radius:14px; box-shadow:0 1px 3px rgba(0,0,0,.1),0 1px 8px ${t.isDark ? "rgba(0,0,0,.15)" : "rgba(0,0,0,.05)"}; color:${t.textPrimary}; }
  /* ── The sign-in card ────────────────────────────────────────────────────
     Opaque, unlike every other card in the app.

     .card is 85% opaque by design: over the flat app background that reads as
     a pane of glass and the 15% showing through changes nothing. The sign-in
     and activation screens are different — behind them is the sunset scene,
     and a bright sky was compositing INTO the card. Measured on Forest Green:
     the effective card ground moved from rgb(21,41,21) to rgb(52,55,32).

     The ratios still cleared 4.5:1, so the contrast suite never saw it. What
     it could not see is that the sky is brighter at the top of the card than
     at the bottom, so the SAME text sat on a different ground depending where
     it fell — which is what "not fully readable" actually looks like. The
     translucent inputs then compounded it, each one compositing over an
     already-shifted card.

     dropBg is the opaque surface every theme already defines, so this stays
     themed and the suite's measured numbers become the real ones. */
  .farm-tilt .card {
    background: ${t.dropBg};
    backdrop-filter: none;
  }
  .card table { color:${t.textPrimary}; }
  .card th { color:${t.textSecondary} !important; }
  .section-header { background:linear-gradient(135deg,${t.sectionGradFrom} 0%,${t.sectionGradTo} 100%); border-bottom:1px solid ${t.cardBorder}; padding:14px 20px; border-radius:14px 14px 0 0; }
  .thead-sticky { position:sticky; top:0; z-index:10; background:${t.isDark ? t.cardBg : "#ffffff"}; backdrop-filter:blur(12px); border-bottom:1px solid ${t.cardBorder}; }
  .thead-sticky th { color:${t.textMuted} !important; }
  .sidebar-bg { background:linear-gradient(180deg,${t.sidebarFrom} 0%,${t.sidebarTo} 100%); border-right:1px solid ${t.cardBorder}; }
  .nav-active { background:${t.navActiveBg}; color:${t.navActiveColor}; font-weight:600; }
  .nav-inactive { color:${t.textMuted}; }
  .nav-inactive:hover { background:${t.navActiveBg}; color:${t.textSecondary}; }
  .page-title { background:linear-gradient(135deg,${t.accentFrom} 0%,${t.accentTo} 100%); -webkit-background-clip:text; -webkit-text-fill-color:transparent; background-clip:text; }
  .combobox-drop { position:absolute; top:100%; left:0; right:0; background:${t.dropBg}; border:1px solid ${t.inputBorder}; border-radius:12px; box-shadow:0 8px 24px rgba(0,0,0,.2); z-index:100; max-height:220px; overflow-y:auto; margin-top:4px; color:${t.textPrimary}; }
  .combobox-item:hover { background:${t.navActiveBg}; }
  .t-primary { color:${t.textPrimary}; }
  .t-secondary { color:${t.textSecondary}; }
  .t-muted { color:${t.textMuted}; }
  .t-card-bg { background:${t.cardBg}; }
  .t-input-bg { background:${t.inputBg}; }
  .t-border { border-color:${t.cardBorder}; }
  .t-header { background:${t.headerBg}; border-color:${t.cardBorder}; }
  .t-main { background:${t.mainBg}; }
  .t-btn-grad { background:linear-gradient(135deg,${t.btnFrom},${t.btnTo}); }
  .modal-bg { background:${t.isDark ? t.dropBg : "#ffffff"}; border-color:${t.cardBorder}; }
  /* Sticky, so a long dialog keeps its title and its close button in view.
     Without this the header scrolls away with the body — on the bulk-add grid
     the heading and the X were pushed off the top as soon as you added a few
     rows, leaving a wall of inputs and no visible way out.
     Two backgrounds, gradient over the opaque surface: the gradient alone is
     translucent, so rows would scroll visibly underneath it. */
  .modal-header {
    position: sticky;
    top: 0;
    z-index: 5;
    border-bottom:1px solid ${t.cardBorder};
    background-image: linear-gradient(135deg,${t.sectionGradFrom},${t.sectionGradTo});
    background-color: ${t.isDark ? t.dropBg : "#ffffff"};
  }
  /* The other half of the same problem. The header was pinned so a long
     dialog kept its title and close button; the ACTIONS scrolled away just
     as readily. On a 900px-tall window the Add Item dialog's Save button sat
     below the fold with nothing to say it was there — the panel scrolled, so
     the dialog looked complete and simply had no way to save.

     Bled out to the panel edges with negative margins because Modal wraps
     its children in a p-5 box; without that the bar would float inside the
     padding with content visible either side of it. */
  .modal-footer {
    position: sticky;
    bottom: 0;
    z-index: 5;
    margin: 0.25rem -1.25rem -1.25rem;
    padding: 0.85rem 1.25rem;
    border-top: 1px solid ${t.cardBorder};
    background-color: ${t.isDark ? t.dropBg : "#ffffff"};
    border-radius: 0 0 16px 16px;
  }
  /* Badge colours come from the accent tokens, which are already chosen per
     theme polarity to clear 4.5:1, and carry !important so the compatibility
     rules below can't repaint a status pill into its own background. */
  .badge-green  { background:${tintBg('16,185,129')}; color:var(--t-accent-green) !important; }
  .badge-red    { background:${tintBg('239,68,68')};  color:var(--t-accent-red) !important; }
  .badge-yellow { background:${tintBg('245,158,11')}; color:var(--t-accent-amber) !important; }
  .badge-blue   { background:${tintBg('59,130,246')}; color:var(--t-accent-blue) !important; }
  .badge-indigo { background:${tintBg('99,102,241')}; color:var(--t-accent-indigo) !important; }
  .badge-purple { background:${tintBg('139,92,246')}; color:var(--t-accent-purple) !important; font-weight:600; }
  .badge-gray   { background:${tintBg('100,116,139')}; color:${t.textMuted} !important; }
  /* ── Theme-aware Alert / Status colors ── */
  .alert-success { background:${t.isDark ? "rgba(16,185,129,.10)" : "rgba(16,185,129,.08)"}; border-color:${t.isDark ? "rgba(16,185,129,.30)" : "rgba(16,185,129,.25)"}; color:${t.isDark ? "#a7f3d0" : "#047857"}; }
  .alert-error   { background:${t.isDark ? "rgba(239,68,68,.10)"  : "rgba(239,68,68,.08)"};  border-color:${t.isDark ? "rgba(239,68,68,.30)"  : "rgba(239,68,68,.25)"};  color:${t.isDark ? "#fecaca" : "#b91c1c"}; }
  .alert-warning { background:${t.isDark ? "rgba(245,158,11,.10)" : "rgba(245,158,11,.08)"}; border-color:${t.isDark ? "rgba(245,158,11,.30)" : "rgba(245,158,11,.25)"}; color:${t.isDark ? "#fde68a" : "#92400e"}; }
  .alert-info    { background:${t.isDark ? "rgba(59,130,246,.10)" : "rgba(59,130,246,.08)"}; border-color:${t.isDark ? "rgba(59,130,246,.30)" : "rgba(59,130,246,.25)"}; color:${t.isDark ? "#bfdbfe" : "#1e40af"}; }
  /* ── Theme text utilities (use instead of hardcoded text-emerald-*) ── */
  .t-text-success { color:${t.isDark ? "#6ee7b7" : "#047857"}; }
  .t-text-error   { color:${t.isDark ? "#fca5a5" : "#dc2626"}; }
  .t-text-warning { color:${t.isDark ? "#fcd34d" : "#b45309"}; }
  .t-text-info    { color:${t.isDark ? "#93c5fd" : "#2563eb"}; }
  /* ── Floating notification surfaces ──
     Toasts and the update card were written as "bg-emerald-900/90" — a solid
     dark panel with near-white copy on it. The generated bridge turns any
     translucent dark panel into a theme tint, which is right for a section
     inside a card and badly wrong for something floating over the page: at 9%
     on a light theme the toast all but disappeared and took its text with it.
     They get their own opaque surface here instead, with a coloured left edge
     doing the job the washed background used to. */
  .t-toast {
    background: var(--t-surface-solid);
    border: 1px solid ${t.cardBorder};
    border-left-width: 4px;
    color: ${t.textPrimary};
    box-shadow: 0 10px 30px ${t.isDark ? "rgba(0,0,0,.45)" : "rgba(15,23,42,.18)"};
  }
  .t-toast-success { border-left-color: var(--t-accent-green); }
  .t-toast-error   { border-left-color: var(--t-accent-red); }
  .t-toast-warning { border-left-color: var(--t-accent-amber); }
  .t-toast-info    { border-left-color: var(--t-accent-blue); }
  .t-toast-success .t-toast-icon { color: var(--t-accent-green); }
  .t-toast-error   .t-toast-icon { color: var(--t-accent-red); }
  .t-toast-warning .t-toast-icon { color: var(--t-accent-amber); }
  .t-toast-info    .t-toast-icon { color: var(--t-accent-blue); }
  /* Rank medals on the Dashboard leaderboards. Gold/silver/bronze are the
     meaning, not decoration, so both halves of each chip are declared
     together and neither is left to the bridge to repaint. */
  .rank-medal { color: #1c1917; }
  .rank-gold   { background: linear-gradient(135deg,#fbbf24,#d97706); }
  .rank-silver { background: linear-gradient(135deg,#e5e7eb,#9ca3af); }
  .rank-bronze { background: linear-gradient(135deg,#d08b4f,#a16207); color: #fff7ed; }
  /* ── Skeleton shimmer for Suspense fallback ── */
  @keyframes t-shimmer { 0% { background-position: -400px 0; } 100% { background-position: 400px 0; } }
  .t-skeleton { background:linear-gradient(90deg, ${t.cardBg} 0%, ${t.isDark ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.04)"} 50%, ${t.cardBg} 100%); background-size:800px 100%; animation:t-shimmer 1.4s linear infinite; border-radius:8px; }
  /* ── Native date / month pickers ──
     Chromium draws ::-webkit-calendar-picker-indicator itself and picks its
     glyph colour from the element's color-scheme, not from the CSS
     color property. The
     default is light, so the indicator came out near-black and all but
     vanished on the dark fields of the ten dark themes (the GST and B2B
     report filters are the visible case). Declaring the scheme per theme
     polarity recolours the glyph AND themes the dropdown panel the picker
     opens, which filter:invert() on the indicator alone would not. */
  input[type="date"], input[type="month"], input[type="datetime-local"], input[type="time"] {
    color-scheme: ${t.isDark ? "dark" : "light"};
  }
  /* The indicator keeps Chromium's own hit-target padding; nudge it so it
     sits inside the field's rounded edge rather than against it. */
  input[type="date"]::-webkit-calendar-picker-indicator,
  input[type="month"]::-webkit-calendar-picker-indicator,
  input[type="datetime-local"]::-webkit-calendar-picker-indicator,
  input[type="time"]::-webkit-calendar-picker-indicator {
    cursor: pointer;
    opacity: .85;
    margin-left: 2px;
  }
  input[type="date"]::-webkit-calendar-picker-indicator:hover,
  input[type="month"]::-webkit-calendar-picker-indicator:hover,
  input[type="datetime-local"]::-webkit-calendar-picker-indicator:hover,
  input[type="time"]::-webkit-calendar-picker-indicator:hover { opacity: 1; }
  /* ── Theme-wide palette remaps ── Every theme (dark or light) remaps the
     hardcoded emerald/slate/purple Tailwind classes used across pages to the
     active theme's colors. For Forest Green (the original design), the
     mapped colors still land on emerald, so nothing visually changes. For
     Ocean Blue, Royal Purple, Light Fresh, etc., the entire UI recolors. ── */
  .text-emerald-100, .text-emerald-200 { color:${t.textPrimary} !important; }
  .text-emerald-300, .text-emerald-300\\/70 { color:${t.textSecondary} !important; }
  .text-emerald-400, .text-emerald-400\\/60, .text-emerald-400\\/70 { color:${t.textSecondary} !important; }
  .text-emerald-500\\/50, .text-emerald-500\\/60, .text-emerald-600\\/40 { color:${t.textMuted} !important; }
  .text-emerald-500 { color:${t.accentFrom} !important; }
  .text-emerald-600 { color:${t.accentFrom} !important; }
  .font-semibold.text-emerald-100, .font-bold.text-emerald-100 { color:${t.textPrimary} !important; }
  /* Status/KPI colours live with the accent tokens below, which pick a shade
     per theme polarity instead of hardcoding the light-mode value. */
  .bg-purple-600 { background:#7c3aed !important; }
  .bg-purple-900\\/30 { background:rgba(139,92,246,.15) !important; }
  .bg-emerald-900\\/10, .bg-emerald-900\\/20, .bg-emerald-900\\/30, .bg-emerald-900\\/40,
  .bg-emerald-900\\/50, .bg-emerald-900\\/80, .bg-emerald-900\\/90,
  .bg-slate-900\\/30, .bg-slate-900\\/50, .bg-slate-800\\/30, .bg-slate-800\\/50 { background:${t.sectionGradFrom} !important; }
  .bg-emerald-800\\/20, .bg-emerald-800\\/30, .bg-emerald-800\\/50 { background:${t.sectionGradTo} !important; }
  /* Sticky table headers and totals footers: near-black in the source, which
     stayed near-black on the four light themes while the text above it was
     repainted dark — 1.2:1. These need the opaque theme surface instead. */
  .bg-emerald-950\\/95, .bg-emerald-950\\/90, .bg-emerald-950\\/80, .bg-emerald-950\\/40,
  .bg-emerald-950, .bg-slate-900\\/95, .bg-slate-800,
  /* Opaque near-black panels (the data-recovery dialog, sync panels). These
     kept their dark surface on the four light themes while the text inside
     them was repainted dark — unreadable at 2.1:1. */
  .bg-slate-900, .bg-slate-950, .bg-gray-900, .bg-gray-950,
  .bg-zinc-900, .bg-neutral-900 { background:var(--t-surface-solid) !important; }

  /* Those panels were authored dark, so their body copy is text-white. Once
     the surface follows the theme the copy has to as well — but not the
     labels on filled accent buttons inside them, which stay white. */
  ${SOLID_SURFACES.map((sel) => `${sel} .text-white`).join(', ')} {
    color: var(--t-text-primary) !important;
  }
  ${SOLID_SURFACES.flatMap((sel) =>
      FILLED_BUTTONS.map((btn) => `${sel} ${btn}, ${sel} ${btn} *`)).join(', ')} {
    color: #fff !important;
  }
  .bg-red-900\\/20, .bg-red-900\\/30 { background:rgba(239,68,68,.06) !important; }
  .bg-amber-900\\/20, .bg-amber-900\\/30 { background:rgba(245,158,11,.06) !important; }
  .bg-purple-900\\/20, .bg-purple-900\\/30 { background:rgba(139,92,246,.06) !important; }
  .bg-blue-900\\/20 { background:rgba(59,130,246,.06) !important; }
  .bg-indigo-900\\/40 { background:rgba(99,102,241,.08) !important; }
  ${TINT_HUES.map(([hue, rgb]) => TINT_STEPS
      .map((o) => `.bg-${hue}-900\\/${o}, .bg-${hue}-800\\/${o}`).join(', ')
    + ` { background: rgba(${rgb}, ${t.isDark ? 0.16 : 0.09}) !important; }`).join('\n  ')}

  /* Neutral text scales used by the backup and sync panels. */
  .text-slate-500, .text-slate-400, .text-gray-500, .text-gray-600,
  .text-zinc-500, .text-neutral-500 { color:${t.textMuted} !important; }
  /* text-gray-700 is NOT in this list: its only use is the dark half of the
     silver rank medal (bg-gray-300), where repainting it to the theme's light
     text left the "2" at 1.9:1 on a pale chip. The generated bridge leaves
     shade 700 alone for the same reason. */
  .text-slate-300, .text-zinc-400 { color:${t.textSecondary} !important; }
  .text-slate-100, .text-slate-200, .text-gray-100 { color:${t.textPrimary} !important; }

  .border-emerald-700\\/30, .border-emerald-700\\/20, .border-emerald-800\\/30 { border-color:${t.cardBorder} !important; }
  .border-red-800\\/30, .border-red-800\\/40 { border-color:rgba(239,68,68,.2) !important; }
  .border-amber-800\\/30, .border-amber-800\\/40 { border-color:rgba(245,158,11,.2) !important; }
  .border-purple-800\\/30 { border-color:rgba(139,92,246,.2) !important; }
  .border-blue-800\\/30 { border-color:rgba(59,130,246,.2) !important; }
  .hover\\:bg-emerald-800\\/30:hover, .hover\\:bg-emerald-800\\/20:hover, .hover\\:bg-emerald-900\\/30:hover, .hover\\:bg-emerald-900\\/40:hover, .hover\\:bg-emerald-900\\/50:hover { background:${t.navActiveBg} !important; }
  .hover\\:bg-purple-900\\/30:hover { background:rgba(139,92,246,.08) !important; }
  .hover\\:text-emerald-300:hover { color:${t.accentFrom} !important; }
  .hover\\:text-red-400:hover { color:#dc2626 !important; }
  .divide-emerald-800\\/30 > :not(:last-child) { border-color:${t.cardBorder} !important; }
  .bg-emerald-500 { background:${t.btnFrom} !important; }
  .bg-emerald-600 { background:${t.btnFrom} !important; }
  .bg-emerald-600\\/20 { background:${t.sectionGradFrom} !important; }
  .border-emerald-600\\/30, .border-emerald-600\\/40 { border-color:${t.cardBorder} !important; }
  .bg-red-600 { background:#dc2626 !important; }
  .bg-emerald-900\\/30 { background:${t.sectionGradFrom} !important; }
  .bg-emerald-900\\/20 { background:${t.sectionGradFrom} !important; }
  .bg-emerald-900\\/50 { background:${t.sectionGradFrom} !important; }
  .sidebar-bg { background:linear-gradient(180deg,${t.sidebarFrom} 0%,${t.sidebarTo} 100%) !important; border-right-color:${t.cardBorder} !important; }
  .sidebar-bg .text-emerald-200 { color:${t.textPrimary} !important; }
  .sidebar-bg .text-emerald-500 { color:${t.accentFrom} !important; }
  .sidebar-bg .text-emerald-300 { color:${t.textSecondary} !important; }
  .sidebar-bg .text-emerald-400\\/60 { color:${t.textMuted} !important; }
  .sidebar-bg .text-emerald-500\\/60 { color:${t.textMuted} !important; }
  .sidebar-bg .nav-active { background:${t.navActiveBg} !important; color:${t.navActiveColor} !important; }
  .modal-bg { background:${t.dropBg} !important; border-color:${t.cardBorder} !important; }
  .modal-header {
    background-image: linear-gradient(135deg,${t.sectionGradFrom},${t.sectionGradTo}) !important;
    background-color: ${t.isDark ? t.dropBg : "#ffffff"} !important;
    border-bottom-color:${t.cardBorder} !important;
  }
  .modal-footer {
    background-color: ${t.isDark ? t.dropBg : "#ffffff"} !important;
    border-top-color:${t.cardBorder} !important;
  }
  .modal-bg .text-emerald-200 { color:${t.textPrimary} !important; }
  .modal-bg .text-emerald-500\\/50 { color:${t.textMuted} !important; }
  .bg-indigo-900\\/40 { background:rgba(99,102,241,.1) !important; }
  .bg-emerald-900\\/40 { background:${t.sectionGradFrom} !important; }
  .bg-red-900\\/40 { background:rgba(239,68,68,.08) !important; }
  .bg-amber-900\\/40 { background:rgba(245,158,11,.08) !important; }
  .bg-blue-900\\/40 { background:rgba(59,130,246,.08) !important; }
  .text-emerald-300 { color:${t.accentFrom} !important; }
  .text-emerald-200 { color:${t.textPrimary} !important; }
  .text-indigo-300 { color:#4f46e5 !important; }
  .text-emerald-300\\/70 { color:${t.textSecondary} !important; }
  .section-header .text-emerald-300 { color:${t.accentFrom} !important; }
  @media (max-width: 768px) {
    .sidebar-desktop { display:none !important; }
    .sidebar-desktop.mobile-open { display:flex !important; }
    .ml-56 { margin-left:0 !important; }
    .mobile-menu-btn { display:flex !important; }
    .card table { display:block; overflow-x:auto; -webkit-overflow-scrolling:touch; }
    .grid-cols-6 { grid-template-columns: repeat(2, 1fr) !important; }
    .grid-cols-4 { grid-template-columns: repeat(2, 1fr) !important; }
    .grid-cols-2 { grid-template-columns: 1fr !important; }
    .header-badges { display:none !important; }
  }
  @media (min-width: 769px) {
    .mobile-menu-btn { display:none !important; }
    .mobile-sidebar-overlay { display:none !important; }
  }
  @media print {
    body * { visibility:hidden; }
    /* #purchase-print was missing here, so printing a purchase produced a
       blank page — every element was hidden and nothing was revealed.
       printToPDF goes through these same rules, so the PDF export depends
       on the document node being listed. */
    /* Reveal the document. Colour is NOT forced to black here any more — the
       templates carry their own print-safe palette, and overriding it stripped
       every accent out of the printed and exported PDF. Elements that must
       stay plain opt in with .doc-plain. */
    #invoice-print, #invoice-print *,
    #purchase-print, #purchase-print * { visibility:visible; }
    #invoice-print .doc-plain, #purchase-print .doc-plain { color:#000 !important; background:#fff !important; }

    /* The Simple invoice and the Purchase document are built from the app's
       themed .card, so on a dark theme they would print dark-on-dark and
       flood the page with ink. Re-ground them on white, then put the brand
       accents back on the parts that carry meaning. The GST Tax Invoice is
       NOT a .card — it ships its own print palette and is left alone. */
    #invoice-print.card, #purchase-print.card,
    #invoice-print.card *, #purchase-print.card * {
      background-color:#fff !important;
      background-image:none !important;
      color:#0f172a !important;
      border-color:#cbd5e1 !important;
      box-shadow:none !important;
      -webkit-text-fill-color:#0f172a !important;
    }
    /* Brand band across the top of the document, and a reversed-out table
       head — the same two devices the GST template uses, so a printed Simple
       invoice and a printed Tax Invoice look like they came from one store. */
    #invoice-print.card .doc-band, #purchase-print.card .doc-band {
      background:linear-gradient(135deg,#047857,#065f46) !important;
      margin:-2rem -2rem 1.5rem !important;
      padding:1.25rem 1.5rem !important;
      border:0 !important;
      border-radius:0 !important;
    }
    #invoice-print.card .doc-band *, #purchase-print.card .doc-band * {
      color:#fff !important;
      -webkit-text-fill-color:#fff !important;
      background:transparent !important;
      border-color:rgba(255,255,255,.3) !important;
    }
    #invoice-print.card .doc-band .doc-accent, #purchase-print.card .doc-band .doc-accent {
      color:#fff !important; -webkit-text-fill-color:#fff !important;
    }
    #invoice-print.card thead tr, #purchase-print.card thead tr {
      background-color:#047857 !important;
    }
    #invoice-print.card thead th, #purchase-print.card thead th {
      color:#fff !important; -webkit-text-fill-color:#fff !important;
      background-color:#047857 !important;
    }
    #invoice-print.card .section-header, #purchase-print.card .section-header {
      background-color:#ecfdf5 !important;
    }
    /* Zebra striping, matching the GST template. */
    #invoice-print.card tbody tr:nth-child(even), #purchase-print.card tbody tr:nth-child(even) {
      background-color:#f8fafc !important;
    }
    #invoice-print.card tbody tr:nth-child(even) td, #purchase-print.card tbody tr:nth-child(even) td {
      background-color:#f8fafc !important;
    }
    #invoice-print.card .doc-accent, #purchase-print.card .doc-accent {
      color:#047857 !important; -webkit-text-fill-color:#047857 !important;
    }
    /* Headings, totals and the store name stay brand green. */
    #invoice-print.card .page-title, #purchase-print.card .page-title,
    #invoice-print.card h1, #purchase-print.card h1,
    #invoice-print.card h2, #purchase-print.card h2,
    #invoice-print.card .text-emerald-300, #purchase-print.card .text-emerald-300,
    #invoice-print.card .text-emerald-400, #purchase-print.card .text-emerald-400 {
      color:#047857 !important;
      -webkit-text-fill-color:#047857 !important;
      background-image:none !important;
    }
    #invoice-print.card .text-red-400, #purchase-print.card .text-red-400 { color:#b91c1c !important; -webkit-text-fill-color:#b91c1c !important; }
    #invoice-print.card .text-amber-400, #purchase-print.card .text-amber-400 { color:#b45309 !important; -webkit-text-fill-color:#b45309 !important; }
    /* Backgrounds are decoration to a browser and get dropped by default;
       on an invoice the header band and table stripes are the design. */
    #invoice-print, #invoice-print *, #purchase-print, #purchase-print * {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    #invoice-print, #purchase-print { position:absolute; left:0; top:0; width:100%; }
    .no-print { display:none !important; }
  }

  /* ── Theme bridge ───────────────────────────────────────────────────────────
     The pages were written with ~1500 hardcoded Tailwind colour utilities, which
     is why "font colors auto-adapt to each theme" was never actually true and why
     a contrast audit found 119 failing text nodes on the default theme alone.
     Rewriting every call site is a large mechanical change; mapping the handful
     of offending utilities onto the theme tokens fixes all of them at once and
     keeps a single place to reason about text colour.

     NEW CODE SHOULD USE .t-muted / .t-secondary / .t-primary DIRECTLY —
     this block exists to carry the existing pages over, not to be extended. */

  /* Muted/label text. The /50 and /60 opacity variants measured 3.6:1 - 4.4:1;
     opacity can never adapt per theme because it only thins one fixed hue. */
  .text-emerald-500\\/50, .text-emerald-500\\/60, .text-emerald-500\\/70,
  .text-emerald-600\\/50, .text-emerald-600\\/60, .text-emerald-600\\/70,
  .text-emerald-400\\/50, .text-emerald-400\\/60,
  .text-emerald-600\\/40, .text-emerald-500\\/40 { color: ${t.textMuted} !important; }

  /* Secondary text and headings inside cards. */
  .text-emerald-400\\/70, .text-emerald-400\\/80, .text-emerald-300\\/70,
  .text-emerald-400, .text-emerald-500, .text-emerald-600 { color: ${t.textSecondary} !important; }

  /* Body/primary text: emerald-100/200/300 are near-white and vanish on the
     four light themes. */
  .text-emerald-100, .text-emerald-200, .text-emerald-300 { color: ${t.textPrimary} !important; }

  /* KPI figures and status text. */
  .text-blue-400,.text-blue-300   { color: var(--t-accent-blue) !important; }
  .text-green-400,.text-green-300 { color: var(--t-accent-green) !important; }
  .text-purple-400,.text-purple-300 { color: var(--t-accent-purple) !important; }
  .text-cyan-400,.text-cyan-300   { color: var(--t-accent-cyan) !important; }
  .text-red-400,.text-red-300     { color: var(--t-accent-red) !important; }
  .text-amber-400,.text-amber-300 { color: var(--t-accent-amber) !important; }
  .text-orange-400,.text-orange-300 { color: var(--t-accent-orange) !important; }
  .text-pink-400,.text-pink-300   { color: var(--t-accent-pink) !important; }
  .text-teal-400,.text-teal-300   { color: var(--t-accent-teal) !important; }
  .text-indigo-400,.text-indigo-300 { color: var(--t-accent-indigo) !important; }
  .text-violet-400,.text-violet-300 { color: var(--t-accent-violet) !important; }
  .text-yellow-400,.text-yellow-300 { color: var(--t-accent-yellow) !important; }

  /* transition-all animates layout properties too (width/height/padding),
     which forces reflow on hover. Narrow it to the properties that are
     actually being animated. */
  .transition-all {
    transition-property: color, background-color, border-color, fill, stroke,
      opacity, box-shadow, transform !important;
  }

  /* Filled emerald surfaces carry white labels (selected tab, primary button).
     Raw emerald-500 and -600 give white only 2.5:1 and 3.8:1, so they are
     replaced — but with the ACTIVE theme's button colour rather than a fixed
     green, which is what kept every primary button emerald on Ocean Blue and
     Royal Purple. Each theme's btnFrom/btnTo pair is dark enough for a white
     label on its own (verified >=4.5:1 across all fourteen).
     The /20-style translucent variants are different class names and are left
     alone — they carry coloured text, not white. */
  .bg-emerald-600, .bg-emerald-500 { background-color: ${t.btnFrom} !important; }
  .hover\\:bg-emerald-500:hover { background-color: ${t.btnTo} !important; }

  /* Text on a filled accent surface keeps its own contrast — don't let the
     colour rules above repaint it. */
  .t-btn-grad .text-white, button.t-btn-grad, .bg-emerald-600, .bg-emerald-500 { color: #fff !important; }

  /* ── Generated bridge ───────────────────────────────────────────────────────
     Everything the hand-written rules above missed. Emitted last so that where
     the two overlap — same selector, same specificity — the generated mapping
     is the one that lands. See buildBridge() for what is deliberately left
     alone and why. */
  ${buildBridge(t)}

  /* Corrected fills for white-labelled buttons the bridge leaves raw. After
     the bridge on purpose: these have to be the last word. */
${whiteLabelCSS()}

  /* ── Printed documents opt out of the theme bridge ──────────────────────────
     The GST invoice is a WHITE page rendered inside a dark-themed app. The
     compatibility rules above are written for dark cards, so they were
     repainting its body text light green on white — "Bank details not
     configured" measured 1.9:1 and the delivery item 1.5:1. The document
     carries its own palette and re-asserts it here, at a specificity the
     bridge can't beat. (#invoice-print.card is the Simple layout, which IS
     a themed card on screen and is handled in @media print instead.) */
  /* .doc-status is excluded throughout: a status pill's colour IS its meaning
     (green paid / amber partial / red unpaid), so it keeps the inline colour
     the template gives it rather than being forced to ink or to white. */
  #invoice-print:not(.card),
  #invoice-print:not(.card) *:not(.doc-status) {
    color: ${DOC_INK} !important;
    -webkit-text-fill-color: ${DOC_INK} !important;
  }
  #invoice-print:not(.card) .doc-band,
  #invoice-print:not(.card) .doc-band *:not(.doc-status),
  #invoice-print:not(.card) thead th:not(.doc-status) {
    color: #fff !important;
    -webkit-text-fill-color: #fff !important;
  }
  /* -webkit-text-fill-color INHERITS and beats the color property when
     painting, so the band's white fill leaked onto the status pill even
     though the selectors above exclude it. The pill hands painting back to
     its own colour here. (No backticks in these comments — the whole block
     is a template literal.) */
  #invoice-print:not(.card) .doc-status {
    -webkit-text-fill-color: currentColor !important;
  }
  #invoice-print:not(.card) .doc-muted {
    color: ${DOC_MUTED} !important;
    -webkit-text-fill-color: ${DOC_MUTED} !important;
  }
  #invoice-print:not(.card) .doc-accent {
    color: ${DOC_ACCENT} !important;
    -webkit-text-fill-color: ${DOC_ACCENT} !important;
  }

  #purchase-print:not(.card),
  #purchase-print:not(.card) *:not(.doc-status) {
    color: ${DOC_INK} !important;
    -webkit-text-fill-color: ${DOC_INK} !important;
  }
  #purchase-print:not(.card) .doc-band,
  #purchase-print:not(.card) .doc-band *:not(.doc-status),
  #purchase-print:not(.card) thead th:not(.doc-status) {
    color: #fff !important;
    -webkit-text-fill-color: #fff !important;
  }
  /* -webkit-text-fill-color INHERITS and beats the color property when
     painting, so the band's white fill leaked onto the status pill even
     though the selectors above exclude it. The pill hands painting back to
     its own colour here. (No backticks in these comments — the whole block
     is a template literal.) */
  #purchase-print:not(.card) .doc-status {
    -webkit-text-fill-color: currentColor !important;
  }
  #purchase-print:not(.card) .doc-muted {
    color: ${DOC_MUTED} !important;
    -webkit-text-fill-color: ${DOC_MUTED} !important;
  }
  #purchase-print:not(.card) .doc-accent {
    color: ${DOC_ACCENT} !important;
    -webkit-text-fill-color: ${DOC_ACCENT} !important;
  }

  /* ── Type scale ─────────────────────────────────────────────────────────────
     12px/700 uppercase was the app's default table header: at that size weight
     700 costs legibility rather than buying emphasis. Lighter weight, a touch
     more size, and letter-spacing reads better and still looks like a header. */
  th, .thead-sticky th {
    font-size: 0.8125rem;
    font-weight: 600;
    letter-spacing: 0.03em;
  }

  /* ── Gradient page titles ───────────────────────────────────────────────────
     -webkit-text-fill-color:transparent makes the heading invisible under
     Windows High Contrast / forced-colors, where background-clip is dropped
     but the transparent fill is not. */
  @media (forced-colors: active) {
    .page-title {
      -webkit-text-fill-color: currentColor;
      background: none;
      color: CanvasText;
    }
  }

${glassButtonCSS(t)}
`;
};

export { THEMES, ACCENTS, buildCSS };
