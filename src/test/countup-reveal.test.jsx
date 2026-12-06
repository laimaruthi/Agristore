/**
 * CountUp — the figure that rolls up when it first comes into view.
 *
 * The two behaviours worth pinning are both "only once" rules, and they cover
 * different mistakes: starting too early (nobody sees it) and starting again
 * (reads as the data changing).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import CountUp from '../components/CountUp';

let observers = [];

beforeEach(() => {
  localStorage.getItem.mockReturnValue(null);
  window.matchMedia = vi.fn().mockImplementation((q) => ({
    matches: false, media: q, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
  observers = [];
  // A real class, not vi.fn(): the hook calls `new IntersectionObserver(...)`,
  // and the shared setup's mock is not reliably newable here.
  class FakeIO {
    constructor(cb) { this.cb = cb; observers.push(this); }
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.IntersectionObserver = FakeIO;
  global.IntersectionObserver = FakeIO;
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
  vi.useFakeTimers();
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const scrollIntoView = () => act(() => {
  observers.forEach((o) => o.cb([{ isIntersecting: true }]));
});

describe('CountUp', () => {
  it('holds at zero until it is actually on screen', () => {
    // Without this, a tile below the fold finishes counting while you are
    // still looking at the top of the page — the animation happens and
    // nobody sees it.
    //
    // The hold lasts until the observer reports, or until the deadline that
    // guards against an observer which never will (see the silent-observer
    // tests below). Stepping just short of that deadline keeps this test
    // about the gating rather than about the fallback.
    const { container } = render(<CountUp value={2400} />);
    expect(container.textContent).toBe('0');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(container.textContent).toBe('0');
  });

  it('counts once it comes into view', () => {
    const { container } = render(<CountUp value={2400} />);
    scrollIntoView();
    act(() => { vi.advanceTimersByTime(1200); });     // the settle timer
    expect(container.textContent).toBe('2,400');
  });

  it('does not re-count when it scrolls past again', () => {
    // A figure that re-counts every time it passes the viewport reads as the
    // data changing, which is alarming on a page about money.
    const { container } = render(<CountUp value={2400} />);
    scrollIntoView();
    act(() => { vi.advanceTimersByTime(1200); });
    expect(container.textContent).toBe('2,400');

    scrollIntoView();                                  // back past it again
    expect(container.textContent).toBe('2,400');       // no drop to zero
  });

  it('does not count itself up on a timer while off screen', () => {
    // useReveal's fail-open timer is right for a section (where "not seen"
    // means invisible) and wrong for a figure (where it means showing zero).
    // With the timer on, every number below the fold counted itself up,
    // unwatched, 1.2s after load — exactly what this gating exists to stop.
    const { container } = render(<CountUp value={999} />);
    act(() => { vi.advanceTimersByTime(1000); });     // short of the deadline
    expect(container.textContent).toBe('0');
    scrollIntoView();
    act(() => { vi.advanceTimersByTime(1200); });
    expect(container.textContent).toBe('999');
  });

  it('shows the figure straight away where there is no observer at all', () => {
    delete window.IntersectionObserver;
    delete global.IntersectionObserver;
    const { container } = render(<CountUp value={777} />);
    act(() => { vi.advanceTimersByTime(1200); });
    expect(container.textContent).toBe('777');
  });

  it('applies the format it is given', () => {
    const { container } = render(<CountUp value={1500} format={(n) => `₹${n}`} />);
    scrollIntoView();
    act(() => { vi.advanceTimersByTime(1200); });
    expect(container.textContent).toBe('₹1500');
  });
});

// ── When the observer never reports ─────────────────────────────────────────
describe('CountUp with a silent observer', () => {
  /**
   * An observer that is constructed and observes but never calls back on its
   * own — the behaviour of a window that has stopped being composited. The
   * callback is kept so a test can fire it LATE, which is what happens when
   * the window is brought forward again.
   */
  const silent = [];
  class SilentIO {
    constructor(cb) {
      this.cb = cb;
      this.observe = () => {}; this.unobserve = () => {}; this.disconnect = () => {};
      silent.push(this);
    }
  }
  const revealLate = () => act(() => {
    silent.forEach((o) => o.cb([{ isIntersecting: true }]));
  });

  beforeEach(() => {
    silent.length = 0;
    window.IntersectionObserver = SilentIO;
    global.IntersectionObserver = SilentIO;
    vi.useFakeTimers();
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('shows the true figure when the observer never fires', async () => {
    // A window that is not being composited — behind another window,
    // minimised — stops producing frames, and IntersectionObserver stops
    // firing with them. Measured in this app: a fresh observer on a fully
    // visible element never fired. Holding at zero meant a real balance
    // displayed as ₹0.00 indefinitely.
    const { container } = render(<CountUp value={7075} format={(n) => `₹${n}`} />);
    expect(container.textContent).toBe('₹0');

    await act(async () => { vi.advanceTimersByTime(2000); });
    expect(container.textContent).toBe('₹7075');
  });

  it('does not animate once it has given up', async () => {
    // The figure is already correct, and nobody watched it arrive. Counting
    // it up now would send a right number back to zero.
    const { container, rerender } = render(<CountUp value={500} />);
    await act(async () => { vi.advanceTimersByTime(2000); });
    expect(container.textContent).toBe('500');

    // A reveal arriving late — the window brought forward, compositing
    // resuming — must NOT send a figure that is already correct back to zero
    // to count up again. That is why `gaveUp` is checked before `seen`.
    revealLate();
    await act(async () => { vi.advanceTimersByTime(16); });
    expect(container.textContent, 'a late reveal restarted the count from zero').toBe('500');

    await act(async () => { vi.advanceTimersByTime(1200); });
    expect(container.textContent).toBe('500');
  });
});
