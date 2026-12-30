// The rows of the layout controls: a container's gap, its grid's columns, rows
// and cells, and a child's share of the width.

import { type Entry, ITEM, itemDocument } from './entry';

const CHILD = `${ITEM}.items[0]`;

/** A container of two texts. */
function container(box: string): string {
  const child = '{ type: text, text: a }';
  return itemDocument(`{ type: container, box: { ${box} }, items: [${child}, ${child}] }`);
}

/** A field of the container's placement tab. */
function layoutField(
  key: string,
  field: string,
  box: string,
  input: string,
  at: Entry['at'] = { path: ITEM, keys: ['box', key] },
): Entry {
  return {
    key: `OptBox.${key}`,
    field,
    screen: 'panel',
    document: container(box),
    select: ITEM,
    open: ['Layout'],
    input,
    at,
  };
}

/** The first of two tracks on `axis`, 7pt wide or a share of 7. */
function tracks(axis: 'columns' | 'rows', fixed: string, share: string): readonly Entry[] {
  const at = { path: `${ITEM}.box.${axis}[0]`, keys: [] };
  return [
    layoutField(`${axis}[]`, 'fixed track', `type: grid, ${axis}: [7, 9]`, fixed, at),
    layoutField(`${axis}[]`, 'shared track', `type: grid, ${axis}: [7fr, 9]`, share, at),
  ];
}

/** A field of the child's own placement tab. */
function childField(key: string, field: string, box: string, input: string): Entry {
  const at = { path: CHILD, keys: ['box', key] };
  return { ...layoutField(key, field, box, input, at), select: CHILD };
}

export const GRID_ENTRIES: readonly Entry[] = [
  layoutField('gap', 'container gap', 'direction: row', 'Spacing'),
  layoutField('columnGap', 'grid gap', 'type: grid, columns: 2', 'Column spacing'),
  layoutField('rowGap', 'grid gap', 'type: grid, columns: 2', 'Row spacing'),
  layoutField('columns', 'grid count', 'type: grid', 'Columns'),
  layoutField('rows', 'grid count', 'type: grid', 'Rows'),
  ...tracks('columns', 'Column 1 width', 'Share for Column 1'),
  ...tracks('rows', 'Row 1 height', 'Share for Row 1'),
  childField('columnSpan', 'cell span', 'type: grid, columns: 9', 'Cells across'),
  childField('rowSpan', 'cell span', 'type: grid, columns: 9', 'Cells down'),
  childField('flexGrow', 'share of the row', 'direction: row', 'Ratio 1'),
];
