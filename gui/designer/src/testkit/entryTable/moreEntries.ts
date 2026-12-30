// The rows of 「その他の設定」, the fields the screens draw from the catalog: a
// named style's, which writes on save, and the document defaults'. A value the
// field cannot show is on a read-only row, with nothing to type in and no ▲▼.

import type { Entry } from './entry';

function namedStyle(key: string, input: string, percent?: 'in %'): Entry {
  return {
    key: `Style.${key}`,
    field: percent === undefined ? 'named style, more' : `named style, more, ${percent}`,
    screen: 'document',
    document: 'styles:\n  s: { color: red }\n',
    open: ['Styles', 's', 'More settings'],
    input,
    at: { keys: ['styles', 's', key] },
    held: percent === undefined ? undefined : '0.7',
    gesture: { press: 'Save' },
  };
}

export const MORE_ENTRIES: readonly Entry[] = [
  namedStyle('letterSpacing', 'Letter spacing'),
  namedStyle('opacity', 'Opacity', 'in %'),
  namedStyle('borderWidth', 'Border width'),
  namedStyle('borderRadius', 'Corner radius'),
  {
    key: 'Style.letterSpacing',
    field: 'document defaults, more',
    screen: 'document',
    document: 'defaults:\n  style: { color: red }\n',
    open: ['Normal text', 'More settings'],
    input: 'Letter spacing',
    at: { keys: ['defaults', 'style', 'letterSpacing'] },
  },
];
