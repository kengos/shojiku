// Which rows stand in each section of a table's settings (`schema/keyRowList.ts`).
// The body of the section draws them.

import { sectionKeys } from './schema/keyPlaces';
import type { KeyRowChoice } from './schema/keyRowList';

type SectionRows = KeyRowChoice & { readonly section: string };

const ofTable = (path: string, section: string): SectionRows => ({
  target: { surface: { kind: 'item', type: 'table' }, path, base: [] },
  section,
});

/** By section, the rows of the table at `path`. */
export const TABLE_KEY_ROWS = {
  rows: (path: string) => ofTable(path, 'rows'),
  pages: (path: string, mode: 'flow' | 'bounded'): SectionRows => ({
    ...ofTable(path, 'pages'),
    // A table drawn as one block reads none of the keys about pages.
    notOffered: mode === 'bounded' ? sectionKeys('Item.table').pages : undefined,
  }),
  empty: (path: string) => ofTable(path, 'empty'),
  style: (path: string): SectionRows => ({
    target: { surface: { kind: 'shape', shape: 'TableHeaderSpec' }, path, base: ['header'] },
    section: 'style',
  }),
};
