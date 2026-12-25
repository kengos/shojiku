import { describe, expect, it } from 'vitest';
import {
  axisSpan,
  hitRect,
  isFiniteRect,
  lineAcross,
  MIN_HIT_PX,
  rectCenter,
  rectContains,
  rectEnd,
  rectSize,
  scaleRect,
  scaleSegment,
  translateRect,
} from './geometry';

describe('scaleRect', () => {
  it('scales every component by the scale factor', () => {
    expect(scaleRect({ x: 1, y: 2, w: 3, h: 4 }, 2)).toEqual({ x: 2, y: 4, w: 6, h: 8 });
  });
});

describe('hitRect', () => {
  it('grows a zero HEIGHT into a centred band — the horizontal-rule case', () => {
    // An axis-aligned `line` reports a zero-thickness placement box, and an SVG
    // rect with a zero side is neither drawn nor clickable, so without this the
    // rule has no selection outline and can never be picked on the canvas.
    expect(hitRect({ x: 10, y: 40, w: 200, h: 0 })).toEqual({
      x: 10,
      y: 40 - MIN_HIT_PX / 2,
      w: 200,
      h: MIN_HIT_PX,
    });
  });

  it('grows a zero WIDTH the same way — a vertical rule', () => {
    expect(hitRect({ x: 40, y: 10, w: 0, h: 200 })).toEqual({
      x: 40 - MIN_HIT_PX / 2,
      y: 10,
      w: MIN_HIT_PX,
      h: 200,
    });
  });

  it('leaves a rect with two real sides exactly as it is', () => {
    // The control for both cases above, and the reason this is not a general
    // minimum-size rule: an ordinary box must not be nudged off the pixels the
    // engine rasterized it at.
    const r = { x: 1, y: 2, w: 3, h: 4 };
    expect(hitRect(r)).toEqual(r);
    // A merely TINY side is deliberately NOT grown — only an exactly-zero one.
    expect(hitRect({ x: 0, y: 0, w: 100, h: 0.2 })).toEqual({ x: 0, y: 0, w: 100, h: 0.2 });
  });

  it('grows BOTH sides of a degenerate point box', () => {
    expect(hitRect({ x: 50, y: 50, w: 0, h: 0 })).toEqual({
      x: 50 - MIN_HIT_PX / 2,
      y: 50 - MIN_HIT_PX / 2,
      w: MIN_HIT_PX,
      h: MIN_HIT_PX,
    });
  });
});

/** A rect whose x, y, w and h all differ, so a function reading the wrong key
 * returns a wrong number. */
const RECT = { x: 10, y: 20, w: 30, h: 50 };

describe('rectSize, rectEnd and rectCenter', () => {
  it('reads x and w on the x axis', () => {
    expect({
      size: rectSize(RECT, 'x'),
      end: rectEnd(RECT, 'x'),
      center: rectCenter(RECT, 'x'),
    }).toEqual({ size: 30, end: 40, center: 25 });
  });

  it('reads y and h on the y axis', () => {
    expect({
      size: rectSize(RECT, 'y'),
      end: rectEnd(RECT, 'y'),
      center: rectCenter(RECT, 'y'),
    }).toEqual({ size: 50, end: 70, center: 45 });
  });
});

describe('axisSpan', () => {
  it('returns the leading and trailing edge of a single rect', () => {
    expect(axisSpan([RECT], 'x')).toEqual({ start: 10, end: 40 });
    expect(axisSpan([RECT], 'y')).toEqual({ start: 20, end: 70 });
  });

  it('takes the smallest start and the largest end from different rects', () => {
    const rects = [
      { x: 50, y: 60, w: 5, h: 6 },
      { x: 3, y: 90, w: 4, h: 100 },
      { x: 20, y: 7, w: 200, h: 8 },
    ];
    expect(axisSpan(rects, 'x')).toEqual({ start: 3, end: 220 });
    expect(axisSpan(rects, 'y')).toEqual({ start: 7, end: 190 });
  });

  it('returns an inverted infinite span for no rects', () => {
    expect(axisSpan([], 'x')).toEqual({
      start: Number.POSITIVE_INFINITY,
      end: Number.NEGATIVE_INFINITY,
    });
  });

  it('keeps a NaN coordinate as NaN', () => {
    expect(axisSpan([RECT, { x: Number.NaN, y: 0, w: 1, h: 1 }], 'x')).toEqual({
      start: Number.NaN,
      end: Number.NaN,
    });
  });
});

describe('rectContains', () => {
  it('includes a point on each of the four edges', () => {
    expect(rectContains(RECT, { x: 10, y: 45 })).toBe(true);
    expect(rectContains(RECT, { x: 40, y: 45 })).toBe(true);
    expect(rectContains(RECT, { x: 25, y: 20 })).toBe(true);
    expect(rectContains(RECT, { x: 25, y: 70 })).toBe(true);
  });

  it('excludes a point just outside each of the four edges', () => {
    expect(rectContains(RECT, { x: 9.999, y: 45 })).toBe(false);
    expect(rectContains(RECT, { x: 40.001, y: 45 })).toBe(false);
    expect(rectContains(RECT, { x: 25, y: 19.999 })).toBe(false);
    expect(rectContains(RECT, { x: 25, y: 70.001 })).toBe(false);
  });
});

describe('isFiniteRect', () => {
  it('accepts a rect of four finite numbers', () => {
    expect(isFiniteRect(RECT)).toBe(true);
  });

  it('refuses a rect with any one of the four numbers not finite', () => {
    expect(isFiniteRect({ ...RECT, x: Number.NaN })).toBe(false);
    expect(isFiniteRect({ ...RECT, y: Number.POSITIVE_INFINITY })).toBe(false);
    expect(isFiniteRect({ ...RECT, w: Number.NEGATIVE_INFINITY })).toBe(false);
    expect(isFiniteRect({ ...RECT, h: Number.NaN })).toBe(false);
  });
});

describe('scaleSegment', () => {
  it('scales every endpoint coordinate by the scale factor', () => {
    expect(scaleSegment({ x1: 1, y1: 2, x2: 3, y2: 4 }, 3)).toEqual({
      x1: 3,
      y1: 6,
      x2: 9,
      y2: 12,
    });
  });
});

describe('lineAcross', () => {
  const rects = [
    { x: 10, y: 20, w: 30, h: 50 },
    { x: 100, y: 5, w: 7, h: 9 },
  ];

  it('draws a vertical line spanning the rects in y for the x axis', () => {
    expect(lineAcross('x', 33, rects)).toEqual({ x1: 33, y1: 5, x2: 33, y2: 70 });
  });

  it('draws a horizontal line spanning the rects in x for the y axis', () => {
    expect(lineAcross('y', 33, rects)).toEqual({ x1: 10, y1: 33, x2: 107, y2: 33 });
  });
});

describe('translateRect', () => {
  it('adds each axis of the offset to its own coordinate and keeps the size', () => {
    expect(translateRect({ x: 10, y: 20, w: 30, h: 40 }, { x: 1.5, y: -7 })).toEqual({
      x: 11.5,
      y: 13,
      w: 30,
      h: 40,
    });
  });
});
