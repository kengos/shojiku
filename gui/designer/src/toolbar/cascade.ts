// The cascade below one place that writes a style: the layers the engine looks a
// style key up in once the place itself has no value for it, and the value each
// part of the place ends up with.
//
// WHICH layers, and in what order, is the engine's to say: the key catalog lists
// them by name for each surface and key (`CatalogField.below`), and this module
// holds none of it. What it knows is where in a document each name is. A name it
// does not know (an engine newer than this Designer) stops the walk: the layer may
// hold the value, so what comes after it is not shown as the value in effect.
//
// The document is read ONCE per context, so that a resolution of many keys (a
// panel tab, the toolbar's controls) does not read it again for each.
//
// Every read is guarded: a throwing, absent or hostile subtree is a layer with no
// value, so a malformed document degrades to "unset" instead of crashing.

import type { CatalogField, ReadFn, StyleSurface } from '@shojiku/designer-core';
import { columnPathInfo } from '../panel/columnsModel';
import { supports } from '../panel/engineSupport';
import { groupPathInfo } from '../panel/groupModel';
import { ruleTablePath } from '../panel/rowConditionOps';
import type { StyleTarget } from '../panel/schema/styleTarget';
import { readRecord, record } from '../wire/record';
import { outerLayers } from './outerLayers';
import { levelValue, namedValue, type StyledNode, styledNode } from './styledNode';

export interface CascadeContext {
  readonly surface: StyleSurface;
  /** The place itself. */
  readonly own: StyledNode;
  /** The places each name of the key catalog's layers stands for, nearest first. */
  readonly layers: Readonly<Record<string, readonly StyledNode[]>>;
  /** The named styles of the document. */
  readonly registry: Readonly<Record<string, unknown>>;
  /** What the engine starts an inherited key at in this document, by key: the
   * catalog's values and the host's font family
   * (`panel/engineDefaults` › `buildStyleFloor`). Empty where the caller gives
   * none. */
  readonly floor: Readonly<Record<string, unknown>>;
  /** The engine's capability keys; `undefined` for one that has them all. */
  readonly capabilities: readonly string[] | undefined;
}

export interface CascadeOptions {
  readonly floor?: Readonly<Record<string, unknown>>;
  readonly capabilities?: readonly string[];
}

/** The value a part of a place has below the place's own `style`. */
export interface BelowValue {
  /** The part, as the key catalog names it. */
  readonly part: string;
  /** The value as it is written; `undefined` where there is none, or where it
   * cannot be told. */
  readonly raw: unknown;
  /** The named style that gives it to the place itself, else `''`. */
  readonly styleName: string;
  /** Where it comes from: `style` for a named style of the place itself, else
   * the layer's name. `unknown` where a layer this Designer does not know comes
   * first, and `null` where no layer has a value. */
  readonly from: string | null;
}

/** What a node that cannot be read is asked as: a place with no style, on the
 * document's defaults alone. */
const NOWHERE: StyleTarget = {
  path: '',
  base: ['style'],
  names: null,
  surface: { kind: 'frameStyle' },
};

/** What is at `keys` under `node`, or `undefined` where a step is not a map. */
function at(node: unknown, keys: readonly string[]): unknown {
  return keys.reduce((value, key) => record(value)?.[key], node);
}

/** The table a part of one is in, or `null` for every other place. A part with no
 * path of its own is written at the table's. */
function tablePathOf({ path, surface }: StyleTarget): string | null {
  if (surface.kind !== 'tableStyle' && surface.kind !== 'columnStyle') {
    return null;
  }
  const entry = columnPathInfo(path) ?? groupPathInfo(path);
  return entry?.tablePath ?? ruleTablePath(path) ?? path;
}

/** The places the layers of the key catalog stand for around `target`. `textItem`,
 * the text a span is in, has none here: no control edits a span through this. */
function layersAround(read: ReadFn, target: StyleTarget): CascadeContext['layers'] {
  const tablePath = tablePathOf(target);
  const shared = {
    outer: outerLayers(read, tablePath ?? target.path),
    defaults: [{ style: readRecord(read, 'defaults')?.style, styleNames: undefined }],
  };
  if (tablePath === null) {
    return shared;
  }
  const table = readRecord(read, tablePath);
  return {
    ...shared,
    row: [styledNode(record(table?.row))],
    header: [styledNode(record(table?.header))],
    table: [styledNode(table)],
  };
}

/** Everything the values of `target` are read from, in one pass over the document.
 * `null` is a place that cannot be read. */
export function cascadeFor(
  read: ReadFn,
  target: StyleTarget | null,
  { floor = {}, capabilities }: CascadeOptions = {},
): CascadeContext {
  const place = target ?? NOWHERE;
  const node = readRecord(read, place.path);
  return {
    surface: place.surface,
    own: {
      style: at(node, place.base),
      styleNames: place.names === null ? undefined : at(node, place.names),
    },
    layers: layersAround(read, place),
    registry: readRecord(read, 'styles') ?? {},
    floor,
    capabilities,
  };
}

/** The value of one part below the place: the nearest layer's that has one. A
 * layer the engine at hand does not look at is left out. */
function valueBelow(
  { layers, registry, capabilities }: CascadeContext,
  key: string,
  { layers: names, needs = {} }: CatalogField['below'][number],
): Omit<BelowValue, 'part'> {
  for (const name of names) {
    if (Object.hasOwn(needs, name) && !supports(capabilities, needs[name])) {
      continue;
    }
    if (!Object.hasOwn(layers, name)) {
      return { raw: undefined, styleName: '', from: 'unknown' };
    }
    for (const node of layers[name]) {
      const found = levelValue(node, registry, key);
      if (found !== null) {
        return { raw: found.raw, styleName: '', from: name };
      }
    }
  }
  return { raw: undefined, styleName: '', from: null };
}

/** What each part of the place has for `field` without the place's own `style`: a
 * row for each part the catalog names, and one where it names none. The named
 * styles of the place itself come first for every part. */
export function belowOwn(
  ctx: CascadeContext,
  field: Pick<CatalogField, 'key' | 'below'>,
): readonly BelowValue[] {
  const named = namedValue(ctx.own, ctx.registry, field.key);
  const parts = field.below.length === 0 ? [{ part: 'own', layers: [] }] : field.below;
  return parts.map((below) => ({
    part: below.part,
    ...(named === null ? valueBelow(ctx, field.key, below) : { ...named, from: 'style' }),
  }));
}
