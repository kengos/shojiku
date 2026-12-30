// The rows of the page setup, the document's version and the bands.

import type { Entry } from './entry';

/** A field of the page setup, which the document settings open with. */
function pageField(
  key: string,
  field: string,
  document: string,
  input: string,
  keys: readonly string[],
): Entry {
  return { key, field, screen: 'document', document, input, at: { keys: ['page', ...keys] } };
}

function paper(side: string, input: string): Entry {
  const document = 'page:\n  size: { orientation: null }\n';
  return pageField(`PageSpec.size.${side}`, 'custom paper', document, input, ['size', side]);
}

function marginSide(side: string, input: string): Entry {
  const document = 'page:\n  margin: {}\n';
  const keys = ['margin', side];
  return pageField(`PageSpec.margin.${side}`, 'page margin, one side', document, input, keys);
}

export const PAGE_ENTRIES: readonly Entry[] = [
  paper('w', 'Width'),
  paper('h', 'Height'),
  pageField('PageSpec.margin', 'page margin, all', 'page:\n  size: A4\n', 'All sides', ['margin']),
  marginSide('top', 'Top'),
  marginSide('right', 'Right'),
  marginSide('bottom', 'Bottom'),
  marginSide('left', 'Left'),
  {
    key: 'Template.version',
    field: 'document version',
    screen: 'document',
    document: 'sections: {}\n',
    open: ['Document properties'],
    input: 'Template version',
    at: { keys: ['version'] },
  },
  {
    key: 'Band.height',
    field: 'header band',
    screen: 'panel',
    document: 'sections:\n  header: { repeat: every_page }\n',
    select: 'sections.header',
    input: 'Height',
    at: { path: 'sections.header', keys: ['height'] },
  },
];
