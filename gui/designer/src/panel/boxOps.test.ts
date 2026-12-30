import { describe, expect, it } from 'vitest';
import { boxAxisSteppable, shownBoxAxis } from './boxOps';

describe('boxOps: what a box axis field shows', () => {
  it('shows the authored value, or the resolved one while the key is unset', () => {
    expect(shownBoxAxis('4mm', 9)).toBe('4mm');
    expect(shownBoxAxis('', 9)).toBe('9');
    expect(shownBoxAxis('', 0)).toBe('0');
  });

  it('shows nothing where the engine resolved none', () => {
    expect(shownBoxAxis('', null)).toBe('');
    expect(shownBoxAxis('', undefined)).toBe('');
  });

  it('steps an absolute length only', () => {
    expect(boxAxisSteppable('4mm')).toBe(true);
    expect(boxAxisSteppable('50%')).toBe(false);
    expect(boxAxisSteppable('')).toBe(false);
  });
});
