// The style reads over the key catalog (see `defs.ts`): which style keys a
// surface takes, and what the engine says about each one.

import { defs } from './defs';
import { type StyleSurface, styleShape, surfaceNodes } from './styleSurface';

/** What the engine says about one `Style` key. */
export interface StyleKeyFacts {
  /** The value it takes at the document root when nothing authors it, in its
   * wire form; `undefined` where absence is the value (no fill, no family). */
  readonly initial: unknown;
  readonly inherited: boolean;
  /** The bounds a numeric key is held to (on the resolved pt for a length);
   * a value outside them is replaced by the engine, with a warning. */
  readonly minimum?: number;
  readonly exclusiveMinimum?: number;
  readonly maximum?: number;
}

/** Every `Style` key the engine takes, in the catalog's (alphabetical) order. */
export function styleKeys(): readonly string[] {
  return Object.keys(defs().Style.properties);
}

/** The engine's facts for one `Style` key, or `undefined` for a key it does not
 * take. */
export function styleKeyFacts(key: string): StyleKeyFacts | undefined {
  const { properties } = defs().Style;
  if (!Object.hasOwn(properties, key)) {
    return undefined;
  }
  const node = properties[key];
  return {
    initial: node['x-shojiku-initial'],
    inherited: node['x-shojiku-inherited'] === true,
    minimum: node.minimum,
    exclusiveMinimum: node.exclusiveMinimum,
    maximum: node.maximum,
  };
}

/** The keys a `style:` on `surface` takes: those that change what it draws, in the
 * order the catalog lists them there. Empty for an item type that takes none or
 * that the catalog does not know. */
export function surfaceStyleKeys(surface: StyleSurface): readonly string[] {
  if (surface.kind === 'style' || surface.kind === 'lineStyle') {
    return Object.keys(styleShape(surface).properties);
  }
  return surfaceNodes(surface).flatMap((node) => node['x-shojiku-style-keys'] ?? []);
}

/** The style keys that change what an item of `type` draws — painted by it, or
 * inherited into what it holds — in `Style` field order. Empty for a type that
 * takes no `style:` (a `line` strokes with its own shape) or that the catalog
 * does not know. */
export function itemStyleKeys(type: string): readonly string[] {
  return surfaceStyleKeys({ kind: 'itemStyle', type });
}

/** Whether `key` changes what an item of `type` draws (`itemStyleKeys`). */
export function itemTakesStyle(type: string, key: string): boolean {
  return itemStyleKeys(type).includes(key);
}

/** The style keys a rich-text span paints with, in `Style` field order. */
export function spanStyleKeys(): readonly string[] {
  return surfaceStyleKeys({ kind: 'spanStyle' });
}
