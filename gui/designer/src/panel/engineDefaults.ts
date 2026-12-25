// The values the engine starts keys at, in the display form the fields render:
// style keys (`engineDefault`) and the keys of every other shape
// (`shapeDefault`, `shapeFlag`). The document defaults editor SEEDS every
// field with the real value it would render at ("seed the display, author only
// what changed"), and the cascade mirror floors an unset inherited key to the
// same value (its default origin). A wasm integration test holds them to the
// real engine: a document with these keys spelled explicitly renders
// pixel-identical to one with no `defaults.style`.
//
// `fontFamily` has no value in the catalog: the engine's default face is the
// locale pack's `fonts.default`, not a fixed id, so it is host-derived and
// threaded in as `defaultFontFamily` (see `buildStyleFloor`).

import { itemInitialOverrides, styleKeyFacts } from '@shojiku/designer-core';
import { INHERITED_STYLE_FIELDS } from './defaultsModel';
import { display } from './itemView';

/** What an unset style key means at the document root, or on an item of `type`
 * when one is given (an item type may start a key at a value of its own: a
 * table's cells are middle-aligned, a form mark strokes a 1 pt outline). `''`
 * where absence is the value, or where the item works the value out itself (a
 * char_grid sizes its glyphs from the cell). */
export function engineDefault(key: string, type = ''): string {
  const own = itemInitialOverrides(type);
  return display(Object.hasOwn(own, key) ? own[key] : styleKeyFacts(key)?.initial);
}

/** What an unset key of a shape other than `Style` means. A shape is named as in
 * the key catalog: a `$defs` name, or `Item.<type>` / `Body.<type>`. */
const SHAPE_DEFAULTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  AnchorOffset: { x: 0, y: 0 },
  Band: { repeat: 'every_page' },
  'Body.flow': { gap: 0 },
  CharGridSpec: { charGap: 0, lineGap: 0 },
  EdgeMapRepr: { top: 0, right: 0, bottom: 0, left: 0 },
  GridSpec: { columns: 1, rows: 1, direction: 'row', gap: 0 },
  'Item.char_grid': { kinsoku: 'school', writingMode: 'horizontal_tb' },
  'Item.page_number': { format: '{page} / {pages}' },
  'Item.repeat': { breakBefore: 'page', cutMarks: false },
  'Item.repeat_flow': { gap: 0 },
  'Item.table': {
    autoPageBreak: true,
    cellPadding: 4,
    emptyBehavior: 'collapse',
    keepTogether: false,
    mergeEmptyCells: false,
    repeatHeader: true,
  },
  LineStyle: { opacity: 1 },
  OptBox: {
    alignItems: 'stretch',
    columnSpan: 1,
    gap: 0,
    justifyContent: 'start',
    margin: 0,
    padding: 0,
    rowSpan: 1,
  },
  PageSpec: { margin: 25, orientation: 'portrait', size: 'A4' },
  RowSpec: { minHeight: 24 },
  TextMark: { padding: '0.4em' },
};

/** What an unset `key` of `shape` means (`RowSpec`, `Item.table`, …), or `''`
 * where the engine works the value out from something else. */
export function shapeDefault(shape: string, key: string): string {
  return display(SHAPE_DEFAULTS[shape][key]);
}

/** Whether an unset on/off `key` of `shape` is on. */
export function shapeFlag(shape: string, key: string): boolean {
  return SHAPE_DEFAULTS[shape][key] === true;
}

/** The engine's default for every inherited style field that has one, which is
 * all but the host-derived `fontFamily`. Keyed by the wire style key. */
export function engineStyleDefaults(): Readonly<Record<string, string>> {
  return Object.fromEntries(
    INHERITED_STYLE_FIELDS.map(({ key }) => [key, engineDefault(key)]).filter(
      ([, value]) => value !== '',
    ),
  );
}

/** The engine-default floor the cascade mirror falls unset inherited keys to:
 * the catalog's defaults plus the host-derived `fontFamily` when the host
 * supplied it. Built once by the Designer and threaded to the format toolbar +
 * the property panel. Absent `defaultFontFamily` → the floor simply omits
 * `fontFamily`, so an unset family resolves to `unset` (no source to show). An
 * empty host family is treated as absent (a floor entry is always a REAL value,
 * so the cascade mirror can trust a present key). */
export function buildStyleFloor(defaultFontFamily?: string): Readonly<Record<string, string>> {
  const defaults = engineStyleDefaults();
  return defaultFontFamily === undefined || defaultFontFamily === ''
    ? defaults
    : { ...defaults, fontFamily: defaultFontFamily };
}
