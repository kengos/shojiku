// When the text in a length input leaves its unit out, and what the badge reads.
// Whether a field invites another unit is in `fields.test.tsx`.

import { expect, it } from 'vitest';
import { badgeText, unitIsImplicit } from './unitBadge';

it('takes a bare number, and no other text, as one without its unit', () => {
  const texts = ['12', ' -12 ', '12.75', 'x12', '12.x', '12mm', ''];
  expect(texts.map((text) => [text, unitIsImplicit(text)])).toEqual([
    ['12', true],
    [' -12 ', true],
    ['12.75', true],
    ['x12', false],
    ['12.x', false],
    ['12mm', false],
    ['', false],
  ]);
});

it('reads the unit the text leaves out, the tag, or both', () => {
  expect(badgeText('pt', '12')).toBe('pt');
  expect(badgeText('pt', '12', 'auto')).toBe('pt · auto');
  expect(badgeText('pt', '12mm', 'auto')).toBe('auto');
  expect(badgeText(undefined, '12', 'auto')).toBe('auto');
  expect(badgeText('pt', '12mm')).toBeUndefined();
});
