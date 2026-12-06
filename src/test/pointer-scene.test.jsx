/**
 * The pointer-reactive layer of the entry-screen backdrop.
 *
 * The two things worth pinning are the opt-outs. A scene that follows the
 * mouse is movement, so prefers-reduced-motion must switch it off; and on a
 * touch device there is no hover, so the "last touched" point would freeze the
 * field in a permanent lean. Both are easy to regress and invisible on the
 * machine you develop on.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import FarmScene from '../components/FarmScene';

/** jsdom has no matchMedia of its own worth using; setup.js stubs one that
 *  always reports false. This drives it per-query. */
function mockMedia({ reducedMotion = false, finePointer = true }) {
  window.matchMedia = vi.fn().mockImplementation((q) => ({
    matches: q.includes('prefers-reduced-motion') ? reducedMotion
           : q.includes('pointer: fine') ? finePointer
           : false,
    media: q, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
}

const move = (x, y) => act(() => {
  window.dispatchEvent(Object.assign(new Event('pointermove'), { clientX: x, clientY: y }));
});

beforeEach(() => {
  localStorage.getItem.mockReturnValue(null);
  // jsdom gives every element a zero-size rect, which the hook treats as
  // "not laid out yet" and skips. Give the stage a real box.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, right: 1000, bottom: 600, width: 1000, height: 600,
    toJSON: () => {},
  });
  // The hook coalesces writes into a frame; run them straight away.
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 1; });
});
afterEach(() => vi.restoreAllMocks());

describe('pointer-reactive scene', () => {
  it('follows the pointer, in normalised and pixel terms', () => {
    mockMedia({});
    const { container } = render(<FarmScene />);
    const stage = container.querySelector('.farm-stage');
    expect(stage.dataset.pointer).toBe('on');

    move(1000, 600);                       // bottom-right corner
    expect(stage.style.getPropertyValue('--farm-mx')).toBe('1.000');
    expect(stage.style.getPropertyValue('--farm-my')).toBe('1.000');
    expect(stage.style.getPropertyValue('--farm-px')).toBe('1000.0px');

    move(500, 300);                        // dead centre
    expect(stage.style.getPropertyValue('--farm-mx')).toBe('0.000');
    expect(stage.style.getPropertyValue('--farm-my')).toBe('0.000');

    move(0, 0);                            // top-left corner
    expect(stage.style.getPropertyValue('--farm-mx')).toBe('-1.000');
  });

  it('reads pointer SPEED as a gust, and lets it fall back to calm', () => {
    vi.useFakeTimers();
    mockMedia({});
    const { container } = render(<FarmScene />);
    const stage = container.querySelector('.farm-stage');
    const gust = () => Number(stage.style.getPropertyValue('--farm-gust') || 0);

    // The first move has nothing to compare against, so there is no gust yet.
    move(100, 400);
    expect(stage.style.getPropertyValue('--farm-gust')).toBe('');

    // A small step is a calm hand.
    move(108, 400);
    expect(gust()).toBeLessThan(0.2);

    // A flick across the window is wind. 60px between frames saturates it.
    move(500, 400);
    expect(gust()).toBe(1);

    // Movement stops producing frames the moment the pointer stops, so a
    // timer has to walk it back down — otherwise the field would stay bent at
    // full gust for as long as you left the mouse still.
    act(() => { vi.advanceTimersByTime(600); });
    expect(gust()).toBeLessThan(0.2);
    vi.useRealTimers();
  });

  it('settles back to centre when the pointer leaves', () => {
    mockMedia({});
    const { container } = render(<FarmScene />);
    const stage = container.querySelector('.farm-stage');
    move(1000, 600);
    expect(stage.style.getPropertyValue('--farm-mx')).toBe('1.000');

    act(() => { document.dispatchEvent(new Event('pointerleave')); });
    // Otherwise the field stays leaning at whatever angle it was abandoned at.
    expect(stage.style.getPropertyValue('--farm-mx')).toBe('0');
    expect(stage.style.getPropertyValue('--farm-my')).toBe('0');
    expect(stage.style.getPropertyValue('--farm-gust')).toBe('0');
  });

  it('stays still for prefers-reduced-motion', () => {
    mockMedia({ reducedMotion: true });
    const { container } = render(<FarmScene />);
    const stage = container.querySelector('.farm-stage');
    expect(stage.dataset.pointer).toBeUndefined();
    move(1000, 600);
    expect(stage.style.getPropertyValue('--farm-mx')).toBe('');
  });

  it('stays still on a touch device', () => {
    // No hover there, so the scene would lock into the lean of whatever was
    // last touched and stay that way.
    mockMedia({ finePointer: false });
    const { container } = render(<FarmScene />);
    expect(container.querySelector('.farm-stage').dataset.pointer).toBeUndefined();
  });

  it('bursts on click and clears the node up again', () => {
    vi.useFakeTimers();
    mockMedia({});
    const { container } = render(<FarmScene />);
    const stage = container.querySelector('.farm-stage');

    act(() => {
      window.dispatchEvent(Object.assign(new Event('pointerdown'), { clientX: 400, clientY: 300 }));
    });
    const burst = stage.querySelector('.farm-burst');
    expect(burst).toBeInTheDocument();
    expect(burst.querySelectorAll('i')).toHaveLength(6);

    // animationend is not guaranteed on a window that stops compositing, so a
    // timer has to be what actually removes it — otherwise every click leaks
    // a node.
    act(() => { vi.advanceTimersByTime(1300); });
    expect(stage.querySelector('.farm-burst')).toBeNull();
    vi.useRealTimers();
  });

  it('recovers after the window was hidden mid-frame', () => {
    mockMedia({});
    const { container } = render(<FarmScene />);
    const stage = container.querySelector('.farm-stage');

    // Simulate the real failure: a frame is requested and never delivered,
    // because rAF does not run on a hidden document.
    window.requestAnimationFrame.mockImplementation(() => 1);
    move(100, 100);
    expect(stage.style.getPropertyValue('--farm-mx')).toBe('');

    // Frames work again, but the gate is still closed from the dropped one.
    window.requestAnimationFrame.mockImplementation((cb) => { cb(0); return 1; });
    move(900, 500);
    expect(stage.style.getPropertyValue('--farm-mx')).toBe('');   // still stuck

    // Returning to the window reopens it.
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    move(900, 500);
    expect(stage.style.getPropertyValue('--farm-mx')).toBe('0.800');
  });

  it('detaches every listener on unmount', () => {
    mockMedia({});
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const { unmount } = render(<FarmScene />);
    const added = add.mock.calls.filter(([e]) => e.startsWith('pointer') || e === 'blur').map(([e]) => e);
    expect(added.length).toBeGreaterThan(0);
    unmount();
    const removed = remove.mock.calls.filter(([e]) => e.startsWith('pointer') || e === 'blur').map(([e]) => e);
    expect(removed.sort()).toEqual(added.sort());
  });
});
