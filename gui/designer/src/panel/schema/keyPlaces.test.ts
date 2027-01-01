// Every key the engine lists on an item, on its box, on a table's row or header, on a
// band, on the body, on the page, on the template or on its document info or defaults
// is shown in exactly one place: an editor made for it, a row of a section, or the
// further settings, which take what the first two leave.

import { itemTypes, surfaceKeys } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { WIRE_ITEM_TYPES } from '../../testkit/itemTypes';
import { ownEditorKeys, sectionKeys, wideRow } from './keyPlaces';

/** The keys known today that have no place of their own. */
const FURTHER: Readonly<Record<string, readonly string[]>> = {
  'Item.list': ['overflowText'],
};

/** The keys known today, spelled out so that one the engine adds fails nothing. */
const KNOWN: Readonly<Record<string, readonly string[]>> = {
  'Item.text': ['bindings', 'data', 'link', 'mark', 'ruby', 'rubySize', 'spans', 'text'],
  'Item.rect': [],
  'Item.line': ['from', 'to'],
  'Item.table': [
    'autoPageBreak',
    'cellPadding',
    'columns',
    'data',
    'emptyBehavior',
    'header',
    'headerGroups',
    'keepTogether',
    'mergeEmptyCells',
    'repeatHeader',
    'row',
  ],
  'Item.page_number': ['format'],
  'Item.image': ['bindings', 'data', 'fit', 'link', 'src'],
  'Item.container': ['items'],
  'Item.repeat': ['breakBefore', 'cell', 'cutMarks', 'data', 'grid'],
  'Item.repeat_flow': ['data', 'gap', 'item'],
  'Item.qr_code': ['bindings', 'data', 'errorCorrection', 'text'],
  'Item.list': ['bindings', 'data', 'overflowText', 'text'],
  'Item.page_break': [],
  'Item.char_grid': [
    'bindings',
    'data',
    'grid',
    'kinsoku',
    'markup',
    'rubySize',
    'text',
    'writingMode',
  ],
  'Item.ellipse': ['anchor', 'data'],
  'Item.checkbox': ['checked', 'data'],
  RowSpec: [
    'alternateStyle',
    'alternateStyleNames',
    'conditionalStyles',
    'height',
    'minHeight',
    'style',
    'styleNames',
  ],
  TableHeaderSpec: ['height', 'style', 'styleNames', 'visuallyHidden'],
  OptBox: [
    'alignItems',
    'columnGap',
    'columnSpan',
    'columns',
    'direction',
    'flexBasis',
    'flexGrow',
    'gap',
    'h',
    'justifyContent',
    'margin',
    'maxHeight',
    'maxWidth',
    'minHeight',
    'minWidth',
    'padding',
    'rowGap',
    'rowSpan',
    'rows',
    'type',
    'w',
    'x',
    'y',
  ],
  Band: ['height', 'items', 'repeat'],
  'Body.flow': ['box', 'gap', 'items', 'type'],
  'Body.absolute': ['items', 'type'],
  PageSpec: ['margin', 'orientation', 'size'],
  Template: ['defaults', 'document', 'formats', 'name', 'page', 'sections', 'styles', 'version'],
  TemplateDefaults: ['currency', 'formats', 'locale', 'style'],
  DocumentMeta: ['authors', 'description', 'keywords', 'language', 'title'],
};

/** What every item panel edits outside these tables. */
const EVERYWHERE = ['type', 'id', 'box', 'style', 'styleNames', 'visible'];

function catalogKeys(shape: string): readonly string[] {
  const keys = surfaceKeys({ kind: 'shape', shape });
  return shape.startsWith('Item.') ? keys.filter((key) => !EVERYWHERE.includes(key)) : keys;
}

describe('where each key is shown', () => {
  it('knows every item type', () => {
    expect(itemTypes()).toEqual(expect.arrayContaining([...WIRE_ITEM_TYPES]));
    expect(Object.keys(KNOWN).filter((shape) => shape.startsWith('Item.'))).toEqual(
      WIRE_ITEM_TYPES.map((type) => `Item.${type}`),
    );
  });

  it.each(Object.entries(KNOWN))('has one place for each key of %s', (shape, known) => {
    const placed = [...ownEditorKeys(shape), ...Object.values(sectionKeys(shape)).flat()];
    expect(catalogKeys(shape)).toEqual(expect.arrayContaining([...known]));
    // None twice, and none the engine does not have.
    expect(new Set(placed).size).toBe(placed.length);
    expect(placed.filter((key) => !catalogKeys(shape).includes(key))).toEqual([]);
    expect(known.filter((key) => !placed.includes(key))).toEqual(FURTHER[shape] ?? []);
  });

  it('has none for a type the Designer does not know', () => {
    expect(ownEditorKeys('Item.constructor')).toEqual([]);
    expect(ownEditorKeys('constructor')).toEqual([]);
    expect(sectionKeys('constructor')).toEqual({});
  });
});

it('gives a row of long choices, a long label or a long text the full width, by its shape and key', () => {
  expect(wideRow('Item.qr_code', 'errorCorrection')).toBe(true);
  expect(wideRow('Item.table', 'emptyBehavior')).toBe(true);
  expect(wideRow('Item.repeat', 'breakBefore')).toBe(true);
  expect(wideRow('Item.repeat_flow', 'gap')).toBe(true);
  expect(wideRow('Item.char_grid', 'writingMode')).toBe(true);
  expect(wideRow('Item.char_grid', 'kinsoku')).toBe(true);
  expect(wideRow('Item.char_grid', 'markup')).toBe(true);
  expect(wideRow('Band', 'repeat')).toBe(true);
  expect(wideRow('Body.flow', 'gap')).toBe(true);
  expect(wideRow('PageSpec', 'orientation')).toBe(true);
  expect(wideRow('Template', 'name')).toBe(true);
  expect(wideRow('Template', 'version')).toBe(true);
  expect(wideRow('DocumentMeta', 'title')).toBe(true);
  expect(wideRow('DocumentMeta', 'description')).toBe(true);
  expect(wideRow('DocumentMeta', 'language')).toBe(false);
  expect(wideRow('Band', 'height')).toBe(false);
  expect(wideRow('Item.qr_code', 'shade')).toBe(false);
  expect(wideRow('Style', 'textOverflow')).toBe(true);
  expect(wideRow('Style', 'writingMode')).toBe(false);
  expect(wideRow('Item.text', 'errorCorrection')).toBe(false);
});
