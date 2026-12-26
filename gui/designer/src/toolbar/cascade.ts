// The cascade LAYERS below one item — the read half of the effective-style
// mirror (`toolbar/effective` resolves a key over them). Gathering is separated
// from resolution because a multi-key resolution (the toolbar's control set,
// the panel's whole decoration tab) reads the document ONCE and then resolves each key
// against the prepared context.
//
// Every layer read is guarded: a throwing/absent/hostile subtree resolves to an
// empty map, so a malformed document degrades to "unset" instead of crashing
// the toolbar. Registry names are attacker strings, so the named-style lookup
// is own-property-guarded — never a prototype walk.

import { formatPath, type PathSegment, parsePath, type ReadFn } from '@shojiku/designer-core';
import { columnPathInfo } from '../panel/columnsModel';
import { frameOf } from '../panel/frameModel';
import { display } from '../panel/itemView';
import { combineToken } from '../panel/typesettingModel';
import { readRecord, record } from '../wire/record';

/** One style value as the display string every resolution compares. A key
 * whose wire form can be a MAP reads through its own codec — without it a
 * `textCombineUpright: { digits: 2 }` in a named style or an ancestor resolves
 * as unset. Every other key keeps `display` (a map there is not a value the
 * panel shows). */
export function styleValue(key: string, raw: unknown): string {
  return key === 'textCombineUpright' ? combineToken(raw) : display(raw);
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/** The item's named-styles value for `key`: listed order, LATER wins.
 * Registry names are hostile strings — own-property-guarded lookup only. */
export function namedValue(
  item: Record<string, unknown>,
  registry: Record<string, unknown>,
  key: string,
): { readonly value: string; readonly styleName: string } | null {
  const names = stringList(item.styleNames);
  for (let i = names.length - 1; i >= 0; i--) {
    const name = names[i];
    if (!Object.hasOwn(registry, name)) {
      continue;
    }
    const value = styleValue(key, record(registry[name])?.[key]);
    if (value !== '') {
      return { value, styleName: name };
    }
  }
  return null;
}

/** One level's resolved value (own style over named styles) — the engine's
 * per-item resolution, reused for ancestors. */
export function levelValue(
  item: Record<string, unknown>,
  registry: Record<string, unknown>,
  key: string,
): string {
  const own = styleValue(key, record(item.style)?.[key]);
  if (own !== '') {
    return own;
  }
  return namedValue(item, registry, key)?.value ?? '';
}

/** The layers a TABLE COLUMN sits on, innermost first (none for any other
 * path). A column is not an item, and the engine's cascade for one of its body cells is not the item cascade:
 * `prepare.rs` resolves each cell over `resolve_row_style(&table.row, …)`, which
 * is `row.style`/`row.styleNames` over the TABLE's own style — and the table's
 * inherited properties do cascade into cells
 * (`table_style_cascades_inherited_properties_but_not_background`).
 *
 * Without these two layers the toolbar reads a column's cascade as empty, so an
 * alignment the row band supplies shows as unset and `alignOp`'s
 * clicking-the-active-option-reverts rule fires on the wrong option: it either
 * does nothing at all or removes an own key and lets the value JUMP. Both were
 * reachable the moment the body-band editor gave `row.style` a GUI.
 *
 * `alternateStyle` and `conditionalStyles` are deliberately NOT layers here: they
 * apply to some rows and not others, and the toolbar shows one value. */
function columnLayers(read: ReadFn, path: string): Record<string, unknown>[] {
  const info = columnPathInfo(path);
  if (info === null) {
    return [];
  }
  const table = readRecord(read, info.tablePath);
  if (table === undefined) {
    return [];
  }
  const rowSpec = record(table.row);
  const rowLayer =
    rowSpec === undefined ? undefined : { style: rowSpec.style, styleNames: rowSpec.styleNames };
  return rowLayer === undefined ? [table] : [rowLayer, table];
}

/** The keys a sub-template frame can sit under. */
const FRAME_KEYS: ReadonlySet<string> = new Set(['cell', 'item']);

/** The node at `segments` when what is inside it inherits its style, else `null`:
 * a `container` item, a sub-template frame (a repeat's `cell`, a card's `item`, a
 * column's `cell`) or a table column. A repeat, a section and a page band have no
 * `style`, and a table reaches its cells through `columnLayers`. A step that can
 * be none of them, such as the `items` list, is not read: it holds everything
 * under it. */
function inheritedNode(
  read: ReadFn,
  segments: readonly PathSegment[],
): Record<string, unknown> | null {
  const last = segments[segments.length - 1];
  if (last.kind === 'key' && !FRAME_KEYS.has(last.key)) {
    return null;
  }
  const path = formatPath(segments);
  const node = readRecord(read, path);
  if (node === undefined) {
    return null;
  }
  const isContainer = last.kind === 'index' && node.type === 'container';
  const inherited = isContainer || columnPathInfo(path) !== null || frameOf(read, path) !== null;
  return inherited ? node : null;
}

/** The ancestor LAYERS of `path`, innermost first: one walk from the selected
 * node outward, one path segment at a time. Each step adds the node it reaches
 * (`inheritedNode`), then, at a table column, the row and the table under it
 * (`columnLayers`). The selected node itself is the item layer, not an ancestor.
 * A layer that cannot be read is skipped and the walk goes on; so is a frame
 * whose owner cannot be read. A path that does not
 * parse contributes none (the item layers still resolve). */
function ancestorLayers(read: ReadFn, path: string): Record<string, unknown>[] {
  let segments: PathSegment[];
  try {
    segments = parsePath(path);
  } catch {
    return [];
  }
  const out: Record<string, unknown>[] = [];
  for (let end = segments.length; end > 0; end--) {
    const step = segments.slice(0, end);
    const node = end === segments.length ? null : inheritedNode(read, step);
    if (node !== null) {
      out.push(node);
    }
    out.push(...columnLayers(read, formatPath(step)));
  }
  return out;
}

/** The cascade layers below one item, read ONCE so a multi-key resolution (the
 * panel's whole 装飾 tab, the toolbar's control set) reads the document a single
 * time. */
export interface CascadeContext {
  readonly item: Record<string, unknown>;
  readonly registry: Record<string, unknown>;
  readonly defaults: Record<string, unknown>;
  readonly ancestors: readonly Record<string, unknown>[];
  /** The engine-default floor (below `defaults.style`): an unset inherited key
   * resolves to this real value with origin `engine`. Empty when the caller
   * threads no floor (the toolbar/panel always do; a bare call resolves the
   * floor-less keys to `unset`, unchanged from before). */
  readonly floor: Readonly<Record<string, unknown>>;
}

/** Gather the cascade layers for the item at `path` (own item, styles registry,
 * `defaults.style`, the ancestor layers of `ancestorLayers` and the
 * engine-default `floor`). A
 * hostile/absent layer resolves to an empty map — the per-key resolver then
 * reads it as unset, never a crash. `floor` is an own-property map keyed by
 * style key (hostile registry/pack strings never reach it — the Designer reads
 * it from the engine's key catalog and adds a length-clipped host family:
 * `panel/engineDefaults` › `buildStyleFloor`). */
export function cascadeContext(
  read: ReadFn,
  path: string,
  floor: Readonly<Record<string, unknown>> = {},
): CascadeContext {
  return {
    item: readRecord(read, path) ?? {},
    registry: readRecord(read, 'styles') ?? {},
    defaults: record(readRecord(read, 'defaults')?.style) ?? {},
    ancestors: ancestorLayers(read, path),
    floor,
  };
}
