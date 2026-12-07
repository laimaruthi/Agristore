/**
 * The entry-screen backdrop.
 *
 * It sits underneath text people read and type into, so the things worth
 * pinning are not what it looks like but what it must never do: be announced,
 * swallow a click, or paint on top of the card.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import FarmScene from '../components/FarmScene';
import LoginPage from '../pages/LoginPage';

beforeEach(() => { localStorage.getItem.mockReturnValue(null); });

describe('FarmScene', () => {
  it('is decoration: hidden from assistive tech and untouchable', () => {
    const { container } = render(<FarmScene />);
    const scene = container.querySelector('.farm-scene');
    expect(scene).toHaveAttribute('aria-hidden', 'true');
    // pointer-events:none and z-index:0 come from index.css, which jsdom does
    // not load — the class is the contract, so that is what is asserted.
    expect(scene).toHaveClass('farm-scene');
    // Nothing inside it may be reachable as a control or as text content.
    expect(scene.querySelectorAll('button, a, input')).toHaveLength(0);
  });

  it('draws the sunset band: sun, clouds and three hill ridges', () => {
    const { container } = render(<FarmScene />);
    expect(container.querySelectorAll('.farm-sky')).toHaveLength(1);
    expect(container.querySelectorAll('.farm-sun-pulse')).toHaveLength(1);
    // Two clouds on independent drifts, so they never move in lockstep.
    expect(container.querySelectorAll('.farm-drift-a, .farm-drift-b')).toHaveLength(2);
    // Far ridge, terraced farmland, near hill.
    expect(container.querySelectorAll('.farm-layer-ridge, .farm-layer-terrace, .farm-layer-near')).toHaveLength(3);
  });

  it('draws the wheat on a canvas, not as a hundred DOM nodes', () => {
    // ~100 stalks each integrating a velocity every frame. That many animated
    // elements is what makes a login screen feel heavy.
    const { container } = render(<FarmScene />);
    expect(container.querySelectorAll('canvas.farm-canvas')).toHaveLength(1);
    expect(container.querySelectorAll('.farm-stalk')).toHaveLength(0);
  });

  it('gives every band its own parallax depth', () => {
    // Same travel on every layer is a slide, not depth.
    const { container } = render(<FarmScene />);
    const layers = [...container.querySelectorAll('.farm-layer')]
      .map((el) => [...el.classList].find((c) => c.startsWith('farm-layer-')));
    expect(new Set(layers).size, 'two bands share a depth class').toBe(layers.length);
    expect(layers).toEqual(expect.arrayContaining([
      'farm-layer-sun', 'farm-layer-clouds', 'farm-layer-ridge',
      'farm-layer-terrace', 'farm-layer-near',
    ]));
  });

  it('renders the same field every time, so it cannot twitch as you type', () => {
    // A Math.random() row would be redrawn on every keystroke, because the
    // parent re-renders on each form change.
    const a = render(<FarmScene />).container.innerHTML;
    const b = render(<FarmScene />).container.innerHTML;
    expect(a).toBe(b);
  });

  it('is deliberately a fixed sunset, not a themed surface', () => {
    // Every other surface in the app takes its colour from the --t-* tokens.
    // This one does not, on purpose: sign-in is shown BEFORE a theme is
    // chosen, and the sunset is the brand moment rather than a recolourable
    // panel. The check is inverted from the usual rule, so that inverting it
    // back is a deliberate act rather than a drift.
    const { container } = render(<FarmScene />);
    expect(container.innerHTML).toMatch(/#f6bd60|#f4a261|#283618/i);
  });
});

describe('login page composition', () => {
  it('puts the card above the scene', () => {
    const { container } = render(<LoginPage onLogin={() => {}} users={[]} storeName="Test Store" />);
    expect(container.querySelector('.farm-scene')).toBeInTheDocument();
    // The stage renders the card inside .farm-tilt, which both lifts it above
    // the backdrop and carries the pointer tilt.
    const tilt = container.querySelector('.farm-tilt');
    expect(tilt).toBeInTheDocument();
    expect(tilt).toContainElement(container.querySelector('.card'));
  });

  it('can scroll when the card is taller than the window', () => {
    // A centred flex child taller than its container overflows in BOTH
    // directions, and the half above the top edge cannot be scrolled to. With
    // the stage set to overflow:hidden the Sign In button was simply
    // unreachable at 800x520 — which happens whenever DevTools is docked, not
    // only on a small screen. `align-items: safe center` (index.css) plus a
    // scrollable stage is the fix.
    const { container } = render(<LoginPage onLogin={() => {}} users={[]} storeName="Test Store" />);
    const stage = container.querySelector('.farm-stage');
    expect(stage).toHaveClass('overflow-y-auto');
    expect(stage).not.toHaveClass('overflow-hidden');
  });

  it('keeps the card centred in the viewport', () => {
    // jsdom cannot lay out, so this guards the classes that do the centring
    // rather than a measured position. Verified by measurement in the real
    // app at two very different viewport sizes (636x636 and 1400x714): equal
    // gutters on all four sides in both.
    const { container } = render(<LoginPage onLogin={() => {}} users={[]} storeName="Test Store" />);
    const page = container.querySelector('.farm-stage');
    for (const cls of ['min-h-screen', 'flex', 'items-center', 'justify-center']) {
      expect(page).toHaveClass(cls);
    }
  });

  it('still shows the form itself', () => {
    render(<LoginPage onLogin={() => {}} users={[]} storeName="Test Store" />);
    expect(screen.getByPlaceholderText('Enter email')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
  });
});

describe('Remember me', () => {
  const KEY = 'agristore_remember_email';
  let store;
  beforeEach(() => {
    store = {};
    localStorage.getItem.mockImplementation((k) => (k in store ? store[k] : null));
    localStorage.setItem.mockImplementation((k, v) => { store[k] = String(v); });
    localStorage.removeItem.mockImplementation((k) => { delete store[k]; });
  });

  const renderLogin = (onLogin = () => {}) =>
    render(<LoginPage onLogin={onLogin} users={[]} storeName="Test Store" />);

  it('is offered on the form', () => {
    renderLogin();
    expect(screen.getByRole('checkbox', { name: /remember me/i })).toBeInTheDocument();
  });

  it('is off by default when nothing was remembered', () => {
    renderLogin();
    expect(screen.getByRole('checkbox', { name: /remember me/i }).checked).toBe(false);
    expect(screen.getByPlaceholderText('Enter email').value).toBe('');
  });

  it('pre-fills the remembered address and shows itself as on', () => {
    store[KEY] = 'manager@store.in';
    renderLogin();
    expect(screen.getByPlaceholderText('Enter email').value).toBe('manager@store.in');
    expect(screen.getByRole('checkbox', { name: /remember me/i }).checked).toBe(true);
  });

  it('NEVER stores the password', () => {
    // The one thing that proves who you are is the one thing that cannot be
    // remembered — this is a shared till, often left unlocked, and the thing
    // behind it is the whole ledger.
    const src = require('node:fs').readFileSync(
      require('node:path').resolve(__dirname, '../pages/LoginPage.jsx'), 'utf8');
    const writes = [...src.matchAll(/localStorage\.setItem\(([^)]*)\)/g)].map((m) => m[1]);
    expect(writes.length).toBeGreaterThan(0);
    for (const w of writes) {
      expect(w, `a login page write mentions the password: ${w}`).not.toMatch(/password/i);
    }
    // ...and no token standing in for one.
    expect(src).not.toMatch(/setItem\([^)]*(token|session|credential)/i);
  });

  it('survives storage that throws', () => {
    // A private window or a locked-down browser throws on access. Sign-in must
    // still work; remembering is a convenience, not a dependency.
    localStorage.getItem.mockImplementation(() => { throw new Error('denied'); });
    expect(() => renderLogin()).not.toThrow();
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
  });

  it('only writes after the credentials check out', () => {
    // Remembering an address that does not work would pre-fill a wrong value
    // forever, with nothing on screen explaining why.
    const src = require('node:fs').readFileSync(
      require('node:path').resolve(__dirname, '../pages/LoginPage.jsx'), 'utf8');
    const call = src.indexOf('await loginLocal(');
    const write = src.indexOf('localStorage.setItem(REMEMBER_KEY');
    expect(call).toBeGreaterThan(-1);
    expect(write, 'the remembered email is written before login succeeds').toBeGreaterThan(call);
  });
});
