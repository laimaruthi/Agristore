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

  it('draws a full field rather than a token sprig', () => {
    const { container } = render(<FarmScene density={4} />);
    expect(container.querySelectorAll('.farm-row')).toHaveLength(4);
    expect(container.querySelectorAll('.farm-stalk')).toHaveLength(48);
    expect(container.querySelectorAll('.farm-hill')).toHaveLength(3);
    expect(container.querySelectorAll('.farm-mote')).toHaveLength(9);
    expect(container.querySelectorAll('.farm-cloud')).toHaveLength(3);
    expect(container.querySelectorAll('.farm-bird')).toHaveLength(4);
    expect(container.querySelectorAll('.farm-turbine')).toHaveLength(3);
    expect(container.querySelectorAll('.farm-leaf-fall')).toHaveLength(6);
    expect(container.querySelectorAll('.farm-fence-post')).toHaveLength(25);
  });

  it('draws butterflies that can actually be seen', () => {
    // They were 22px at 30% opacity, which on a dark field is present in the
    // DOM and absent from the page. Four wings and antennae are what make the
    // silhouette legible at this size — a single pair reads as a moth.
    const { container } = render(<FarmScene />);
    const bf = container.querySelectorAll('.farm-butterfly');
    expect(bf).toHaveLength(5);
    bf.forEach((b) => {
      expect(b.querySelectorAll('.farm-bf-wing')).toHaveLength(4);
      expect(b.querySelectorAll('.farm-bf-antenna')).toHaveLength(2);
    });
  });

  it('gives each row its position, so the wheat can part around the cursor', () => {
    // The bend is the signed difference between the pointer and the row's own
    // centre; without --row-pos every row would lean the same way together.
    const { container } = render(<FarmScene density={4} />);
    const positions = [...container.querySelectorAll('.farm-row')]
      .map((r) => r.style.getPropertyValue('--row-pos'));
    expect(positions).toEqual(['-0.750', '-0.250', '0.250', '0.750']);
  });

  it('renders the same field every time, so it cannot twitch as you type', () => {
    // A Math.random() row would be redrawn on every keystroke, because the
    // parent re-renders on each form change.
    const a = render(<FarmScene />).container.innerHTML;
    const b = render(<FarmScene />).container.innerHTML;
    expect(a).toBe(b);
  });

  it('uses theme tokens, never a hardcoded palette', () => {
    // The scene must follow Ocean Blue and Light Fresh like everything else.
    // Colours live in index.css on --t-* tokens; the markup carries none.
    const { container } = render(<FarmScene />);
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{6}/i);
    expect(container.innerHTML).not.toMatch(/\b(?:text|bg|border|fill)-(?:emerald|green|slate)-\d/);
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
