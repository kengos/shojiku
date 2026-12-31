import { afterEach, expect, it } from 'vitest';
import { releaseCatalog, restoreCatalog } from '../testkit/catalogRelease';
import { pageSizeChoices } from './pageSizeChoices';

afterEach(restoreCatalog);

const PREFERRED = ['Letter', 'Legal', 'A4'];

it('leads with the sizes of the locale, in its order, and lists each of the others once', () => {
  expect(pageSizeChoices(undefined, PREFERRED, 'A4')).toEqual({
    unoffered: null,
    preferred: PREFERRED,
    others: ['A3', 'A5', 'B4', 'B5', 'Tabloid'],
  });
});

it('leaves out the sizes the engine does not have', () => {
  expect(pageSizeChoices([], PREFERRED, 'A4')).toEqual({
    unoffered: null,
    preferred: ['Letter', 'A4'],
    others: [],
  });
  expect(pageSizeChoices(['page.size.presets'], [], 'A4').others).toHaveLength(8);
});

it('keeps the size of the document where it is not one of them', () => {
  expect(pageSizeChoices([], PREFERRED, 'Legal').unoffered).toBe('Legal');
  expect(pageSizeChoices(undefined, PREFERRED, 'A2').unoffered).toBe('A2');
  expect(pageSizeChoices([], PREFERRED, null).unoffered).toBeNull();
});

it('follows the engine to a size of its own', () => {
  releaseCatalog(['PageSize', 'oneOf'], '0', { enum: ['A4', 'A2'] });
  expect(pageSizeChoices(undefined, [], 'A4').others).toEqual(['A4', 'A2']);
});
