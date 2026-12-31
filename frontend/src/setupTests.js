import '@testing-library/jest-dom';
import { configure, cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

configure({ asyncUtilTimeout: 15000 });

function createMemoryStorage() {
  const store = new Map();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key) {
      const k = String(key);
      return store.has(k) ? store.get(k) : null;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key) {
      store.delete(String(key));
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    }
  };
}

function hasWorkingStorage(storage) {
  try {
    if (!storage) return false;
    if (
      typeof storage.getItem !== 'function' ||
      typeof storage.setItem !== 'function' ||
      typeof storage.removeItem !== 'function' ||
      typeof storage.clear !== 'function'
    ) {
      return false;
    }
    const probeKey = '__bdpharm_storage_probe__';
    storage.setItem(probeKey, '1');
    const ok = storage.getItem(probeKey) === '1';
    storage.removeItem(probeKey);
    return ok;
  } catch {
    return false;
  }
}

function ensureStorage(name) {
  const winStorage = typeof window !== 'undefined' ? (() => {
    try { return window[name]; } catch { return undefined; }
  })() : undefined;
  const globalStorage = (() => {
    try { return globalThis[name]; } catch { return undefined; }
  })();

  if (hasWorkingStorage(winStorage) && hasWorkingStorage(globalStorage)) {
    return;
  }

  const fallback = hasWorkingStorage(winStorage)
    ? winStorage
    : hasWorkingStorage(globalStorage)
      ? globalStorage
      : createMemoryStorage();

  if (typeof window !== 'undefined') {
    Object.defineProperty(window, name, {
      configurable: true,
      writable: true,
      value: fallback
    });
  }
  Object.defineProperty(globalThis, name, {
    configurable: true,
    writable: true,
    value: fallback
  });
}

ensureStorage('localStorage');
ensureStorage('sessionStorage');

if (typeof window !== 'undefined') {
  window.scrollTo = () => {};

  if (!window.matchMedia) {
    window.matchMedia = (query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    });
  }

  if (typeof window.ResizeObserver === 'undefined') {
    window.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }

  if (typeof window.IntersectionObserver === 'undefined') {
    window.IntersectionObserver = class IntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    };
  }

  if (typeof window.HTMLElement !== 'undefined' && !window.HTMLElement.prototype.scrollIntoView) {
    window.HTMLElement.prototype.scrollIntoView = () => {};
  }
}

afterEach(() => {
  cleanup();
  try {
    globalThis.localStorage?.clear();
    globalThis.sessionStorage?.clear();
  } catch {
    // Ignore storage access errors in restricted environments
  }
  if (typeof window !== 'undefined' && window.history?.replaceState) {
    window.history.replaceState(null, '', window.location.pathname || '/');
  }
});
