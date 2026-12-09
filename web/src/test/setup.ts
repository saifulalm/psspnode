import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

/**
 * Setup global untuk test web (jsdom).
 */

// jsdom tidak mengimplementasikan matchMedia — dipakai MUI untuk cek media query.
if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

// ResizeObserver tidak ada di jsdom — dipakai MUI DataGrid.
if (!('ResizeObserver' in window)) {
  class ResizeObserverStub {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  (window as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;
}

// `react-use-measure` (dependency @react-three/fiber) membaca `screen` sebagai
// global. Tanpa ini, merender <Canvas> di jsdom melempar
// "ReferenceError: screen is not defined".
if (!('screen' in globalThis)) {
  Object.defineProperty(globalThis, 'screen', {
    value: { width: 1440, height: 900, availWidth: 1440, availHeight: 900 },
    configurable: true,
    writable: true,
  });
}

// Bersihkan DOM & mock setelah setiap test.
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
