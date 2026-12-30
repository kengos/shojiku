// The rows of the placement tab's size limits and spacing: an item's least and
// greatest size, its padding and its margin.

import { type Entry, flowDocument, ITEM, itemDocument } from './entry';

const TEXT = '{ type: text, text: a }';

const limits = (
  [
    ['minWidth', 'Min width'],
    ['maxWidth', 'Max width'],
    ['minHeight', 'Min height'],
    ['maxHeight', 'Max height'],
  ] as const
).map(
  ([key, input]): Entry => ({
    key: `OptBox.${key}`,
    field: 'size limits',
    screen: 'panel',
    document: itemDocument(TEXT),
    select: ITEM,
    open: ['Layout', 'Size limits'],
    input,
    at: { path: ITEM, keys: ['box', key] },
  }),
);

const SIDES = [
  ['top', 'Top'],
  ['right', 'Right'],
  ['bottom', 'Bottom'],
  ['left', 'Left'],
] as const;

/** The padding or margin fields of the text at `select`. What places it, which
 * `where` names, decides which margin sides offer `auto`. */
function spacing(
  edge: 'padding' | 'margin',
  document: string,
  where = '',
  select = ITEM,
): readonly Entry[] {
  const name = edge === 'padding' ? 'Padding' : 'Margin';
  const place = {
    screen: 'panel',
    document,
    select,
    open: ['Layout', 'Spacing'],
  } as const;
  return [
    {
      ...place,
      key: `OptBox.${edge}`,
      field: `all sides${where}`,
      input: `${name} (all sides)`,
      at: { path: select, keys: ['box', edge] },
    },
    ...SIDES.map(
      ([side, label]): Entry => ({
        ...place,
        key: `OptBox.${edge}.${side}`,
        field: `one side${where}`,
        input: `${name}: ${label}`,
        at: { path: select, keys: ['box', edge, side] },
      }),
    ),
  ];
}

const ROW = itemDocument(`{ type: container, box: { direction: row }, items: [${TEXT}] }`);

export const SPACING_ENTRIES: readonly Entry[] = [
  ...limits,
  ...spacing('margin', flowDocument(TEXT), ', flow body'),
  ...spacing('margin', itemDocument(TEXT), ', body by coordinates'),
  ...spacing('margin', ROW, ', in a row', `${ITEM}.items[0]`),
  ...spacing('padding', flowDocument(TEXT)),
];
