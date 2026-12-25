import { describe, expect, it } from 'vitest';
import {
  axisOps,
  DEFAULT_GRID_STEP,
  GRID_STEPS,
  gridStep,
  normalizeGridStep,
  type SnapOptions,
  snappedTarget,
} from './plan';

describe('normalizeGridStep', () => {
  it('passes the offered steps and off through', () => {
    expect(normalizeGridStep(0)).toBe(0);
    for (const step of GRID_STEPS) {
      expect(normalizeGridStep(step)).toBe(step);
    }
  });

  it('degrades anything else to the default', () => {
    expect(normalizeGridStep(3)).toBe(DEFAULT_GRID_STEP);
    expect(normalizeGridStep(-4)).toBe(DEFAULT_GRID_STEP);
    expect(normalizeGridStep(999)).toBe(DEFAULT_GRID_STEP);
    expect(normalizeGridStep(Number.NaN)).toBe(DEFAULT_GRID_STEP);
    expect(normalizeGridStep('4')).toBe(DEFAULT_GRID_STEP);
    expect(normalizeGridStep(undefined)).toBe(DEFAULT_GRID_STEP);
  });
});

const snap = (over: Partial<SnapOptions>): SnapOptions => ({
  grid: 8,
  threshold: 6,
  bypass: false,
  ...over,
});

describe('gridStep', () => {
  it('is the grid of the options, and 0 while Alt bypasses snapping', () => {
    expect(gridStep(snap({}))).toBe(8);
    expect(gridStep(snap({ bypass: true }))).toBe(0);
  });
});

describe('snappedTarget', () => {
  const sibling = { x: 0, y: 0, w: 1, h: 1 };

  it('adds the guide offset to the moved value and ignores the grid', () => {
    expect(snappedTarget(10, 5, { offset: -1.25, at: 99, sibling }, snap({}))).toBe(13.75);
  });

  it('rounds the moved value to the grid when no guide applies', () => {
    expect(snappedTarget(10, 5, null, snap({}))).toBe(16);
  });

  it('returns the moved value itself when no guide applies and Alt is held', () => {
    expect(snappedTarget(10, 5, null, snap({ bypass: true }))).toBe(15);
  });
});

describe('axisOps', () => {
  const pt = (value: number) => ({ pt: value, unit: null });

  it('emits one op per changed value, in the order of the entries', () => {
    expect(
      axisOps('sections.body.items[0]', [
        { key: 'h', base: pt(30), target: 45 },
        { key: 'w', base: pt(100), target: 100 },
        { key: 'x', base: { pt: 72, unit: 'in' }, target: 144 },
      ]),
    ).toEqual([
      { op: 'setScalar', path: 'sections.body.items[0]', keys: ['box', 'h'], value: 45 },
      { op: 'setScalar', path: 'sections.body.items[0]', keys: ['box', 'x'], value: '2in' },
    ]);
  });

  it('emits nothing when no value changed', () => {
    expect(axisOps('a[0]', [{ key: 'y', base: pt(3), target: 3 }])).toEqual([]);
  });

  it('refuses every entry when one target cannot be written', () => {
    expect(
      axisOps('a[0]', [
        { key: 'x', base: pt(0), target: 5 },
        { key: 'y', base: pt(0), target: Number.NaN },
      ]),
    ).toBeNull();
  });
});
