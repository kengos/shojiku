// What a node of the document sits in, as layers of the cascade: the places that
// hand their inherited style keys down to it, nearest first.
//
// Every read is guarded: a layer that cannot be read is skipped and the walk
// goes on, so a malformed document loses that layer alone.

import { formatPath, type PathSegment, type ReadFn } from '@shojiku/designer-core';
import { columnPathInfo } from '../panel/columnsModel';
import { frameOf } from '../panel/frameModel';
import { segmentsOf } from '../panel/listEntryPath';
import { readRecord, record } from '../wire/record';
import { type StyledNode, styledNode } from './styledNode';

/** The layers a column's cell takes from the table around it, nearest first: the
 * body row, then the table. None for any other path. `alternateStyle` and
 * `conditionalStyles` are not among them: they apply to some rows and not
 * others, and one control shows one value. */
function columnLayers(read: ReadFn, path: string): StyledNode[] {
  const info = columnPathInfo(path);
  const table = info === null ? undefined : readRecord(read, info.tablePath);
  return table === undefined ? [] : [styledNode(record(table.row)), styledNode(table)];
}

/** The keys a sub-template frame can sit under. */
const FRAME_KEYS: ReadonlySet<string> = new Set(['cell', 'item']);

/** The node at `segments` when what is inside it inherits its style, else `null`:
 * a `container` item, a sub-template frame (a repeat's `cell`, a card's `item`, a
 * column's `cell`) or a table column. A repeat, a section and a page band have no
 * `style`, and a table reaches its cells through `columnLayers`. A step that can
 * be none of them, such as the `items` list, is not read: it holds everything
 * under it. */
function inheritedNode(read: ReadFn, segments: readonly PathSegment[]): StyledNode | null {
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
  return inherited ? styledNode(node) : null;
}

/** The layers around the item, the frame or the table at `path`, nearest first:
 * one walk outward, one path segment at a time. Each step adds the node it
 * reaches (`inheritedNode`), then, at a table column, the row and the table under
 * it (`columnLayers`). The node at `path` is not one of them. A frame whose owner
 * cannot be read is skipped too, and a path that does not parse has none. */
export function outerLayers(read: ReadFn, path: string): readonly StyledNode[] {
  const segments = segmentsOf(path) ?? [];
  const out: StyledNode[] = [];
  for (let end = segments.length - 1; end > 0; end--) {
    const step = segments.slice(0, end);
    const node = inheritedNode(read, step);
    if (node !== null) {
      out.push(node);
    }
    out.push(...columnLayers(read, formatPath(step)));
  }
  return out;
}
