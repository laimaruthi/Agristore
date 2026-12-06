/**
 * Count-up and the notification bell.
 *
 * The count-up is the one piece of animation in this app that can display a
 * WRONG VALUE rather than merely the right value without motion — a frozen
 * count shows a number that was never true. That is what most of this covers.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { renderHook } from '@testing-library/react';
import { useCountUp } from '../hooks/useCountUp';
import { AlertsBell } from '../components/HeaderTools';

function mockMedia(reducedMotion) {
  window.matchMedia = vi.fn().mockImplementation((q) => ({
    matches: q.includes('prefers-reduced-motion') ? reducedMotion : true,
    media: q, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
}

beforeEach(() => {
  localStorage.getItem.mockReturnValue(null);
  mockMedia(false);
  vi.useFakeTimers();
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('useCountUp', () => {
  it('runs its opening count from zero', () => {
    // The count as the dashboard opens is the one people actually watch.
    // Seeded from the target instead, there is nothing to animate on the first
    // pass and the figures just appear — which is how this shipped at first.
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    const { result } = renderHook(() => useCountUp(42));
    expect(result.current).toBe(0);
    act(() => { vi.advanceTimersByTime(1200); });
    expect(result.current).toBe(42);
  });

  it('starts on the real figure for reduced motion, with no frame of zero', () => {
    mockMedia(true);
    const { result } = renderHook(() => useCountUp(42));
    expect(result.current).toBe(42);
  });

  it('lands on the true figure even when frames never arrive', () => {
    // This is the important one. rAF does not run on a hidden or occluded
    // window; without the settle timer the tile would sit showing a
    // part-counted number that was never the real value.
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    const { result, rerender } = renderHook(({ v }) => useCountUp(v), { initialProps: { v: 0 } });
    rerender({ v: 250 });
    expect(result.current).toBe(0);              // no frames yet
    act(() => { vi.advanceTimersByTime(1200); });
    expect(result.current).toBe(250);            // settled regardless
  });

  it('counts from the previous figure, not from zero', () => {
    const frames = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { frames.push(cb); return 1; });
    const { result, rerender } = renderHook(({ v }) => useCountUp(v), { initialProps: { v: 0 } });
    rerender({ v: 100 });
    act(() => { vi.advanceTimersByTime(1200); });
    expect(result.current).toBe(100);

    // 100 -> 101 must not run all the way up from zero again.
    frames.length = 0;
    rerender({ v: 101 });
    act(() => { frames.forEach((f) => f(performance.now() + 1)); });
    expect(result.current).toBeGreaterThanOrEqual(100);
  });

  it('skips the animation entirely for reduced motion', () => {
    mockMedia(true);
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    const { result, rerender } = renderHook(({ v }) => useCountUp(v), { initialProps: { v: 5 } });
    expect(result.current).toBe(5);
    rerender({ v: 999 });
    expect(result.current).toBe(999);
    expect(raf).not.toHaveBeenCalled();
  });

  it('shows 0 rather than NaN for a missing figure', () => {
    const { result } = renderHook(() => useCountUp(undefined));
    expect(result.current).toBe(0);
  });
});

describe('AlertsBell', () => {
  const render_ = (counts) => render(
    <AlertsBell {...counts} setPage={() => {}} setItemsStockFilter={() => {}} />
  );

  it('is completely still when nothing is wrong', () => {
    const { container } = render_({ lowStock: 0, expiring: 0, overdue: 0 });
    expect(container.querySelector('.bell-ring')).toBeNull();
    expect(container.querySelector('.bell-waiting')).toBeNull();
    expect(container.querySelector('.bell-halo')).toBeNull();   // no badge, no halo
    expect(screen.getByRole('button')).toHaveAccessibleName(/nothing needs attention/i);
  });

  it('keeps animating for as long as anything is outstanding', () => {
    // Not a one-off announcement: an alert nobody has dealt with carries on
    // asking. The halo loops and the glyph swings until the count is cleared.
    const { container } = render_({ lowStock: 2, expiring: 0, overdue: 0 });
    act(() => { vi.advanceTimersByTime(2000); });   // well past any one-shot
    expect(container.querySelector('.bell-waiting')).not.toBeNull();
    expect(container.querySelector('.bell-halo')).not.toBeNull();
    expect(container.querySelector('.bell-badge')).not.toBeNull();
  });

  it('stops the moment the last alert is cleared', () => {
    const { container, rerender } = render_({ lowStock: 2, expiring: 0, overdue: 0 });
    expect(container.querySelector('.bell-waiting')).not.toBeNull();
    rerender(<AlertsBell lowStock={0} expiring={0} overdue={0} setPage={() => {}} setItemsStockFilter={() => {}} />);
    expect(container.querySelector('.bell-waiting')).toBeNull();
    expect(container.querySelector('.bell-halo')).toBeNull();
  });

  it('rings when the count rises', () => {
    const { container, rerender } = render_({ lowStock: 1, expiring: 0, overdue: 0 });
    expect(container.querySelector('.bell-ring')).toBeNull();

    rerender(<AlertsBell lowStock={3} expiring={0} overdue={0} setPage={() => {}} setItemsStockFilter={() => {}} />);
    expect(container.querySelector('.bell-ring')).not.toBeNull();
    expect(container.querySelector('.bell-pulse')).not.toBeNull();

    // And stops, so the next rise can ring again. A class left on the element
    // cannot be re-added, so a bell that never resets only ever rings once.
    act(() => { vi.advanceTimersByTime(1000); });
    expect(container.querySelector('.bell-ring')).toBeNull();
  });

  it('stays quiet when the count falls', () => {
    // Clearing an alert is good news; it does not need chasing.
    const { container, rerender } = render_({ lowStock: 5, expiring: 0, overdue: 0 });
    act(() => { vi.advanceTimersByTime(1000); });
    rerender(<AlertsBell lowStock={1} expiring={0} overdue={0} setPage={() => {}} setItemsStockFilter={() => {}} />);
    expect(container.querySelector('.bell-ring')).toBeNull();
  });
});
