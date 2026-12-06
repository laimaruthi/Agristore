// Test Setup File
import '@testing-library/jest-dom';
import { vi } from 'vitest';

// Mock localStorage
const localStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
};
global.localStorage = localStorageMock;

// Mock sessionStorage
const sessionStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
};
global.sessionStorage = sessionStorageMock;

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
