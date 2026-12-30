// What the DOCUMENT says a border is: the engine's `borderWidth`/`borderColor`/
// `borderStyle` are each a SCALAR (all four sides) OR a per-side
// `{ top/right/bottom/left }` map, and they are NON-inherited (cascade =
// own > named styles only). The panel's generic style resolution
// (`effective.ts`) flattens every value through `display()`, which drops a map
// to `''` — so borders need this dedicated resolver.
//
// Reads resolve the cascade-EFFECTIVE per-side state (for the diagram) plus the
// item's OWN raw form and the below-own cascade (which `borderOps` needs for
// minimal-wire writes). What a style and its named styles hold is asked of
// `toolbar/styledNode`, as everywhere else.

import type { ReadFn } from '@shojiku/designer-core';
import { namedValue, ownValue, type StyledNode, styledNode } from '../toolbar/styledNode';
import { readRecord, record } from '../wire/record';
import { allBlank, type SideMap, uniform } from './borderSides';
import type { BorderProp, BorderView } from './borderTypes';

/** A finite, non-negative width; anything else (negative, non-finite, string,
 * array) reads as 0 = off — a hostile in-memory value never crashes the read. */
function sideWidth(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}

/** A string side value (color/style); anything else reads as `''` = unset. */
function sideString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** Parse a raw `borderWidth` value into per-side numbers. Scalar → all sides;
 * map → per side (missing/hostile side = 0); anything else → all 0. */
function parseWidth(raw: unknown): SideMap<number> {
  if (typeof raw === 'number') {
    return uniform(sideWidth(raw));
  }
  const map = record(raw);
  if (map === undefined) {
    return uniform(0);
  }
  return {
    top: sideWidth(map.top),
    right: sideWidth(map.right),
    bottom: sideWidth(map.bottom),
    left: sideWidth(map.left),
  };
}

/** Parse a raw `borderColor`/`borderStyle` value into per-side strings. */
function parseStr(raw: unknown): SideMap<string> {
  if (typeof raw === 'string') {
    return uniform(raw);
  }
  const map = record(raw);
  if (map === undefined) {
    return uniform('');
  }
  return {
    top: sideString(map.top),
    right: sideString(map.right),
    bottom: sideString(map.bottom),
    left: sideString(map.left),
  };
}

/** Resolve one border property over the item + registry, parsed with `parse`. */
function resolveProp<T>(
  node: StyledNode,
  registry: Record<string, unknown>,
  key: string,
  parse: (raw: unknown) => SideMap<T>,
): BorderProp<T> {
  const ownRaw = ownValue(node, key);
  const ownPresent = ownRaw !== undefined;
  const named = namedValue(node, registry, key);
  const cascade = parse(named?.raw);
  if (ownPresent) {
    return { effective: parse(ownRaw), origin: 'own', styleName: '', ownRaw, ownPresent, cascade };
  }
  if (named !== null) {
    return {
      effective: cascade,
      origin: 'style',
      styleName: named.styleName,
      ownRaw,
      ownPresent: false,
      cascade,
    };
  }
  return {
    effective: parse(undefined),
    origin: 'unset',
    styleName: '',
    ownRaw,
    ownPresent: false,
    cascade,
  };
}

/** Resolve the full border view for the item at `path`. */
export function readBorder(read: ReadFn, path: string): BorderView {
  const node = styledNode(readRecord(read, path));
  const registry = readRecord(read, 'styles') ?? {};
  return {
    width: resolveProp(node, registry, 'borderWidth', parseWidth),
    color: resolveProp(node, registry, 'borderColor', parseStr),
    style: resolveProp(node, registry, 'borderStyle', parseStr),
  };
}

/** Whether the item draws any border at all (any side with a width). */
export function hasAnyBorder(view: BorderView): boolean {
  return !allBlank(view.width.effective, 0);
}
