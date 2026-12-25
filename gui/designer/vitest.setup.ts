// Vitest setup for the component tests (jsdom). Two shims live here, kept out of
// `src` so they are not coverage targets:
//   1. React Testing Library auto-cleanup — without `globals: true`, RTL does
//      not register its own afterEach, so rendered trees would leak between
//      tests and `screen` queries would match stale nodes.
//   2. A minimal `ImageData` — jsdom ships no canvas backend (and we avoid the
//      heavy native `canvas` dep), so `paintPage` needs a stand-in to construct
//      the image it hands to a (faked) 2D context. Real ImageData painting is
//      covered by the browser e2e in engine/wasm.

import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(cleanup);

// jsdom has no canvas backend: `getContext('2d')` logs a noisy "Not
// implemented" error and returns null. Return null quietly instead — that IS
// the underlay's real "no 2D context" branch, minus the console spam. (Guarded
// for the node-env integration test, which has no HTMLCanvasElement.)
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = () => null;
}

if (typeof globalThis.ImageData === 'undefined') {
  class ImageDataShim {
    readonly data: Uint8ClampedArray;
    readonly width: number;
    readonly height: number;
    constructor(data: Uint8ClampedArray, width: number, height: number) {
      this.data = data;
      this.width = width;
      this.height = height;
    }
  }
  globalThis.ImageData = ImageDataShim as unknown as typeof ImageData;
}

// jsdom ships no ResizeObserver; Headless UI's anchored popovers (Listbox
// options etc.) observe the trigger element to keep the portal positioned.
// Geometry is meaningless under jsdom anyway, so a no-op observer suffices —
// the anchored-position look is verified in the browser catalog, not here.
if (typeof globalThis.ResizeObserver === 'undefined') {
  class ResizeObserverShim {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverShim as unknown as typeof ResizeObserver;
}

// jsdom ships no PointerEvent: RTL's `fireEvent.pointerDown(el, { pointerId,
// clientY })` would fall back to the bare Event constructor and silently DROP
// those fields, so the drag tests would exercise nothing. A MouseEvent-based
// shim keeps the coordinate init and carries the pointer fields through.
if (typeof window !== 'undefined' && typeof window.PointerEvent === 'undefined') {
  class PointerEventShim extends window.MouseEvent {
    readonly pointerId: number;
    readonly isPrimary: boolean;
    readonly pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
      this.isPrimary = init.isPrimary ?? false;
      this.pointerType = init.pointerType ?? 'mouse';
    }
  }
  window.PointerEvent = PointerEventShim as unknown as typeof PointerEvent;
}

// jsdom's `setPointerCapture` accepts only the id of the one mouse it models and
// throws for every other pointer, because a dispatched event presses nothing.
// The drag tests press with ids of their own, so capture does nothing here. A
// test that checks capture replaces the method on its own element.
if (typeof Element !== 'undefined') {
  Element.prototype.setPointerCapture = () => {};
}

// Vitest's `URL.createObjectURL` reads a jsdom Blob through jsdom's internals,
// which jsdom 31.3 moved, so it throws. jsdom has no object URLs of its own. A
// fixed URL stands in; a test that checks the URL stubs `URL` itself.
if (typeof window !== 'undefined') {
  URL.createObjectURL = () => 'blob:jsdom';
  URL.revokeObjectURL = () => {};
}
