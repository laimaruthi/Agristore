// Test Setup File
import '@testing-library/jest-dom';
import { vi } from 'vitest';

// ── Web storage ───────────────────────────────────────────────────────────────
// These used to be bare vi.fn()s: every setItem went nowhere and every getItem
// answered undefined. Anything that WRITES a preference and READS IT BACK —
// "Remember me", the text-size control, a banner dismissed for the day — was
// therefore testable only in the direction of "was setItem called", and a
// feature that stored the wrong key, or never read it, passed just the same.
//
// They are still spies, so `expect(localStorage.setItem).toHaveBeenCalledWith(...)`
// keeps working; they are now spies over a real in-memory store, so round
// trips behave like the browser — including returning null, not undefined,
// for a key that was never set.
const webStorage = () => {
  const store = new Map();
  return {
    getItem: vi.fn((k) => (store.has(String(k)) ? store.get(String(k)) : null)),
    setItem: vi.fn((k, v) => { store.set(String(k), String(v)); }),
    removeItem: vi.fn((k) => { store.delete(String(k)); }),
    clear: vi.fn(() => store.clear()),
    key: vi.fn((i) => [...store.keys()][i] ?? null),
    get length() { return store.size; },
  };
};

global.localStorage = webStorage();
global.sessionStorage = webStorage();

// Mock window.matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// Mock IntersectionObserver / ResizeObserver.
//
// Real CLASSES, not vi.fn().mockImplementation(() => ({...})). The hooks call
// `new IntersectionObserver(...)`, and an arrow function is not a constructor
// — the mock threw "is not a constructor" the moment any test rendered a
// component that observes something. It stayed hidden for a long time only
// because the components that do so were not in those tests' trees.
//
// The callback is kept on the instance so a test can drive a reveal by hand:
//   const io = IntersectionObserver.instances.at(-1);
//   io.trigger(true);
class MockObserver {
  static instances = [];
  constructor(callback) {
    this.callback = callback;
    this.elements = new Set();
    this.observe = (el) => { this.elements.add(el); };
    this.unobserve = (el) => { this.elements.delete(el); };
    this.disconnect = () => { this.elements.clear(); };
    this.takeRecords = () => [];
    /** Fire the callback for everything currently observed. */
    this.trigger = (isIntersecting = true) => {
      this.callback(
        [...this.elements].map((target) => ({ target, isIntersecting, intersectionRatio: isIntersecting ? 1 : 0 })),
        this
      );
    };
    MockObserver.instances.push(this);
  }
}

global.IntersectionObserver = MockObserver;
global.ResizeObserver = MockObserver;
if (typeof window !== 'undefined') {
  window.IntersectionObserver = MockObserver;
  window.ResizeObserver = MockObserver;
}

// Suppress console errors during tests (optional)
// vi.spyOn(console, 'error').mockImplementation(() => {});
