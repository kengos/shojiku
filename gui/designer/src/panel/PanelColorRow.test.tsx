import { describe, expect, it } from 'vitest';
import { unreadColor } from './PanelColorRow';

describe('unreadColor', () => {
  it.each([
    ['blue', 'blue'],
    ['#b91c1c', undefined],
    ['', undefined],
  ])('of "%s" is %s', (value, unread) => {
    expect(unreadColor(value)).toBe(unread);
  });
});
