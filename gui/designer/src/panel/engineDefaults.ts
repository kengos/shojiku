// The values the engine starts keys at, read from its key catalog and in the
// display form the fields render: style keys (`engineDefault`) and the keys of
// every other shape (`shapeDefault`, `shapeFlag`). The document defaults editor
// SEEDS every field with the real value it would render at ("seed the display,
// author only what changed"), and the cascade mirror floors an unset inherited
// key to the same value (its default origin). A wasm integration test holds the
// style defaults to the real engine: a document with these keys spelled
// explicitly renders pixel-identical to one with no `defaults.style`.
//
// `fontFamily` has no value in the catalog: the engine's default face is the
// locale pack's `fonts.default`, not a fixed id, so it is host-derived and
// threaded in as `defaultFontFamily` (see `buildStyleFloor`).

import {
  itemStyleInitial,
  keyInitial,
  type StyleSurface,
  surfaceInitial,
} from '@shojiku/designer-core';
import { INHERITED_STYLE_FIELDS } from './defaultsModel';
import { display } from './itemView';

/** What an unset style key means at the document root, or on an item of `type`
 * when one is given (an item type may start a key at a value of its own: a
 * table's cells are middle-aligned, a form mark strokes a 1 pt outline). `''`
 * where absence is the value, or where the item works the value out itself (a
 * char_grid sizes its glyphs from the cell). */
export function engineDefault(key: string, type = ''): string {
  return display(itemStyleInitial(type, key));
}

/** What an unset style key means on any place that writes a style: the header
 * row's fill, a column's vertical alignment. `''` as for `engineDefault`. */
export function surfaceDefault(surface: StyleSurface, key: string): string {
  return display(surfaceInitial(surface, key));
}

/** What an unset `key` of a shape other than `Style` means, or `''` where the
 * engine works the value out from something else. `shape` is named as in the key
 * catalog: `RowSpec`, or `Item.<type>` / `Body.<type>`. */
export function shapeDefault(shape: string, key: string): string {
  return display(keyInitial(shape, key));
}

/** Whether an unset on/off `key` of `shape` is on. */
export function shapeFlag(shape: string, key: string): boolean {
  return keyInitial(shape, key) === true;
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
