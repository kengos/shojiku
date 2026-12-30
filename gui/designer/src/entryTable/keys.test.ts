// @vitest-environment node
//
// The list of the entry table's rows against the engine's catalog: every key that
// takes a number or a length has a row, or a reason why no field takes a typed
// number for it. It asks for at least one row a key, not one for each place: a
// second field that writes a key and has no row of its own fails nothing here.
// Every area of rows has its test beside this file, and no table is left over.

import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AREAS, ENTRIES, NO_FIELD } from '../testkit/entryTable/entries';
import {
  type CatalogSchema,
  numericKeys,
  readCatalog,
  type SchemaNode,
} from '../testkit/entryTable/schemaKeys';

const sides = (key: string) => ['bottom', 'left', 'right', 'top'].map((side) => `${key}.${side}`);

/** The keys that take a number or a length, as the catalog has them today, the
 * ones that take any value among them. A key the engine adds is not here, not
 * even when 「その他の設定」 lists it from the catalog by itself: the PR that gives
 * it a field adds it here and gives it a row. */
const KNOWN_KEYS: readonly string[] = [
  'AnchorOffset.x',
  'AnchorOffset.y',
  'Band.height',
  'Body.flow.gap',
  'BoxSpec.h',
  'BoxSpec.w',
  'BoxSpec.x',
  'BoxSpec.y',
  'CharGridSpec.cellSize',
  'CharGridSpec.charGap',
  'CharGridSpec.charsPerLine',
  'CharGridSpec.lineGap',
  'CharGridSpec.lines',
  'Column.width',
  'GridSpec.columnGap',
  'GridSpec.columns',
  'GridSpec.gap',
  'GridSpec.rowGap',
  'GridSpec.rows',
  'HeaderGroup.span',
  'Item.char_grid.rubySize',
  'Item.line.from.x',
  'Item.line.from.y',
  'Item.line.to.x',
  'Item.line.to.y',
  'Item.repeat_flow.gap',
  'Item.table.cellPadding',
  'Item.text.rubySize',
  'LabeledEnumValue.value',
  'LineStyle.opacity',
  'LineStyle.width',
  'MarkBinding.equals',
  'OptBox.columnGap',
  'OptBox.columnSpan',
  'OptBox.columns',
  'OptBox.columns[]',
  'OptBox.flexGrow',
  'OptBox.gap',
  'OptBox.h',
  'OptBox.margin',
  ...sides('OptBox.margin'),
  'OptBox.maxHeight',
  'OptBox.maxWidth',
  'OptBox.minHeight',
  'OptBox.minWidth',
  'OptBox.padding',
  ...sides('OptBox.padding'),
  'OptBox.rowGap',
  'OptBox.rowSpan',
  'OptBox.rows',
  'OptBox.rows[]',
  'OptBox.w',
  'OptBox.x',
  'OptBox.y',
  'PageSpec.margin',
  ...sides('PageSpec.margin'),
  'PageSpec.size.h',
  'PageSpec.size.w',
  'RowSpec.height',
  'RowSpec.minHeight',
  'Schema.enum[]',
  'Schema.example',
  'Schema.maxItems',
  'Schema.maxLength',
  'Schema.maximum',
  'Schema.minItems',
  'Schema.minLength',
  'Schema.minimum',
  'Schema.precision',
  'Schema.recommendedStyle',
  'Style.borderRadius',
  'Style.borderWidth',
  ...sides('Style.borderWidth'),
  'Style.fontSize',
  'Style.letterSpacing',
  'Style.lineHeight',
  'Style.opacity',
  'Style.textCombineUpright.digits',
  'TableHeaderSpec.height',
  'Template.version',
  'TextMark.padding',
  'VisibleBinding.equals',
];

const REGISTERED: readonly string[] = [...ENTRIES.map(({ key }) => key), ...Object.keys(NO_FIELD)];

/** What is wrong with the registered keys against a catalog: a known key it no
 * longer has, one with neither a row nor a reason, and a row for a key that is
 * not in the list above. */
function problems(catalog: CatalogSchema, registered: readonly string[]): readonly string[] {
  const inCatalog = numericKeys(catalog);
  return [
    ...KNOWN_KEYS.filter((key) => !inCatalog.includes(key)).map((key) => `${key}: gone`),
    ...KNOWN_KEYS.filter((key) => !registered.includes(key)).map((key) => `${key}: no row`),
    ...registered.filter((key) => !KNOWN_KEYS.includes(key)).map((key) => `${key}: not listed`),
  ];
}

/** The catalog after the engine gives `Style` one more key. */
function withStyleKey(key: string, node: SchemaNode): CatalogSchema {
  const catalog = readCatalog();
  const { Style } = catalog.$defs;
  const properties = { ...Style.properties, [key]: node };
  return { ...catalog, $defs: { ...catalog.$defs, Style: { ...Style, properties } } };
}

describe('the keys of the table', () => {
  it('are every number and length key the catalog has today, each with a row or a reason', () => {
    expect(problems(readCatalog(), REGISTERED)).toEqual([]);
  });

  it('miss one that has neither', () => {
    const without = REGISTERED.filter((key) => key !== 'Column.width');
    expect(problems(readCatalog(), without)).toEqual(['Column.width: no row']);
  });

  it('miss one the engine takes away', () => {
    expect(problems(withStyleKey('fontSize', { type: 'string' }), REGISTERED)).toEqual([
      'Style.fontSize: gone',
    ]);
  });

  it('take no notice of one the engine adds', () => {
    const grown = withStyleKey('tilt', { $ref: '#/$defs/Length' });
    expect(numericKeys(grown)).toContain('Style.tilt');
    expect(problems(grown, REGISTERED)).toEqual([]);
  });
});

describe('the areas of the table', () => {
  const named = (dir: string, end: string) =>
    readdirSync(new URL(dir, import.meta.url))
      .filter((name) => name.endsWith(end))
      .map((name) => name.slice(0, -end.length))
      .sort();
  const areas = Object.keys(AREAS).sort();

  it('each have the test that makes their table', () => {
    expect(named('.', '.test.ts').filter((name) => name !== 'keys')).toEqual(areas);
  });

  it('are all the tables there are', () => {
    const tables = named('../testkit/entryTable/expected/', '.txt');
    expect(tables.filter((name) => !areas.includes(name))).toEqual([]);
  });
});
