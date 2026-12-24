// Pure layer-tree model: the document outline built by walking the template
// TEXT through designer-core's capped materialization — never the box index,
// so the tree stays correct when a render fails. Every node carries the same
// structural path grammar the box index / diagnostics / palette use, so a
// tree row, a canvas box, and a diagnostic all address one node through the
// shared selection. The walk follows the palette's binding walk (items /
// headerGroups + columns → a column's cell frame / a repeat's cell frame / a
// repeat_flow's card frame → their items) and never throws — hostile
// or malformed documents degrade to an empty or truncated view. What the drag
// and the post-edit selection do with the built tree is `reorder.ts` /
// `selection.ts`.

import { MAX_TEMPLATE_BYTES_CEILING, parseTemplate, readTemplate } from '@shojiku/designer-core';

/** Nesting cap for the walk — bounds hostile deep nesting and any cyclic
 * structure YAML anchors could express through the materialized view. */
export const MAX_TREE_DEPTH = 32;

/** Total node cap — bounds the DOM weight a hostile/huge document can demand.
 * The walk stops here and the view reports `truncated`. */
export const MAX_TREE_NODES = 1024;

export interface TreeNode {
  /** Structural path (the box-index grammar) — the shared-selection key. */
  readonly path: string;
  /** The wire `type` (`text`/`table`/…), or a structural kind the wire has no
   * type string for: `section:header|body|footer`, `column`, `header_group`,
   * `cell_frame` / `card_frame` for a sub-template frame (a repeat's or a
   * column's `cell:`, a repeat_flow's `item:`), and `item` for a
   * malformed/typeless entry. Display is localized for known
   * kinds; an unknown wire type displays verbatim. */
  readonly kind: string;
  /** Content-derived label (clipped), or `null` → display the kind's name. */
  readonly label: string | null;
  readonly children: readonly TreeNode[];
  /** The item authors a `visible:` binding, so whether it draws depends on
   * the data. The tree does NOT evaluate the predicate — that is the
   * engine's answer, arriving as the preview — it only reports that one
   * exists. A COLLAPSED item emits no placed box at all, so clicking its row
   * highlights nothing on canvas; without this marker that reads as a broken
   * editor rather than as the document doing what it was told. */
  readonly conditional?: boolean;
}

export interface TreeView {
  readonly roots: readonly TreeNode[];
  /** True when a cap (node budget or depth) cut the walk short. */
  readonly truncated: boolean;
}

import { record } from '../wire/record';
import { bindingKey, pickLabel, spanLabel } from './nodeFields';

export { MAX_LABEL_CHARS } from './nodeFields';

const SECTION_NAMES = ['header', 'body', 'footer'] as const;

/** Mutable walk budget shared across the recursion. */
interface Walk {
  nodes: number;
  truncated: boolean;
}

/** Take one node from the budget; false = budget exhausted (mark truncated). */
function take(walk: Walk): boolean {
  if (walk.nodes >= MAX_TREE_NODES) {
    walk.truncated = true;
    return false;
  }
  walk.nodes += 1;
  return true;
}

function walkItems(
  walk: Walk,
  prefix: string,
  items: readonly unknown[],
  depth: number,
): TreeNode[] {
  if (depth > MAX_TREE_DEPTH) {
    walk.truncated = true;
    return [];
  }
  const out: TreeNode[] = [];
  for (let index = 0; index < items.length; index++) {
    if (!take(walk)) {
      break;
    }
    out.push(itemNode(walk, `${prefix}[${index}]`, items[index], depth));
  }
  return out;
}

/** A node for one sequence entry. A malformed (non-map) entry still gets a
 * row — every sibling index must stay visible so reorder from/to indices
 * match the document, never a filtered view. */
function itemNode(walk: Walk, path: string, entry: unknown, depth: number): TreeNode {
  const item = record(entry);
  if (item === undefined) {
    return { path, kind: 'item', label: null, children: [] };
  }
  const kind = typeof item.type === 'string' && item.type !== '' ? item.type : 'item';
  // `spans` is asked after `text`/`data` and before `id` — it is real content,
  // so it outranks an identifier, but the engine only reads it when `text`/`data`
  // are absent, and the row must not name a key the page does not draw.
  const label = pickLabel(item.text, bindingKey(item.data), spanLabel(item.spans), item.id);
  const children: TreeNode[] = [];
  if (Array.isArray(item.items)) {
    children.push(...walkItems(walk, `${path}.items`, item.items, depth + 1));
  }
  // Header groups come before the columns, the order the table draws them in
  // (the group row sits above the label row).
  if (Array.isArray(item.headerGroups)) {
    for (let index = 0; index < item.headerGroups.length; index++) {
      if (!take(walk)) {
        break;
      }
      children.push(groupNode(`${path}.headerGroups[${index}]`, item.headerGroups[index]));
    }
  }
  if (Array.isArray(item.columns)) {
    for (let index = 0; index < item.columns.length; index++) {
      if (!take(walk)) {
        break;
      }
      children.push(columnNode(walk, `${path}.columns[${index}]`, item.columns[index], depth + 1));
    }
  }
  // The owner's type decides, as it does for the panel (`frameOf`): a `cell:`
  // under anything but a repeat is not a frame the form would open.
  if (kind === 'repeat') {
    children.push(...frameNode(walk, `${path}.cell`, item.cell, 'cell_frame', depth));
  }
  if (kind === 'repeat_flow') {
    children.push(...frameNode(walk, `${path}.item`, item.item, 'card_frame', depth));
  }
  const conditional = record(item.visible) !== undefined;
  return conditional
    ? { path, kind, label, children, conditional }
    : { path, kind, label, children };
}

/** A node for one `headerGroups` entry. A group is a leaf — its label is the
 * only content it carries, and the columns it spans are their own siblings. */
function groupNode(path: string, entry: unknown): TreeNode {
  const label = pickLabel(record(entry)?.label);
  return { path, kind: 'header_group', label, children: [] };
}

function columnNode(walk: Walk, path: string, entry: unknown, depth: number): TreeNode {
  const column = record(entry);
  if (column === undefined) {
    return { path, kind: 'column', label: null, children: [] };
  }
  const label = pickLabel(column.label, bindingKey(column.data));
  const children = frameNode(walk, `${path}.cell`, column.cell, 'cell_frame', depth);
  return { path, kind: 'column', label, children };
}

/** The ONE row for a sub-template frame, its fields under it — or nothing when
 * the owner carries no such map. The frame is a real node the canvas selects
 * and the panel edits (`FrameForm`), so it gets a row rather than having its
 * children hoisted into the owner; it has no index, so it is neither a reorder
 * source nor (a sub-template) a drop receiver. */
function frameNode(
  walk: Walk,
  path: string,
  value: unknown,
  kind: 'cell_frame' | 'card_frame',
  depth: number,
): TreeNode[] {
  const frame = record(value);
  if (frame === undefined || !take(walk)) {
    return [];
  }
  const items = Array.isArray(frame.items) ? frame.items : [];
  return [
    { path, kind, label: null, children: walkItems(walk, `${path}.items`, items, depth + 1) },
  ];
}

/** Build the outline from template text. `null` when the text does not parse
 * to a map (malformed YAML, over the size cap, an alias bomb, a non-map root)
 * — the tree shows its empty state; the canvas keeps its last good preview.
 * Parsed at the CEILING cap: this is editor-held text an image can legally push
 * past the 2 MiB default, and the tree must stay populated for it. */
export function buildTree(source: string): TreeView | null {
  let raw: unknown;
  try {
    raw = readTemplate(parseTemplate(source, MAX_TEMPLATE_BYTES_CEILING));
  } catch {
    return null;
  }
  const root = record(raw);
  if (root === undefined) {
    return null;
  }
  const sections = record(root.sections);
  const walk: Walk = { nodes: 0, truncated: false };
  const roots: TreeNode[] = [];
  if (sections !== undefined) {
    for (const name of SECTION_NAMES) {
      const section = record(sections[name]);
      if (section === undefined || !take(walk)) {
        continue;
      }
      const items = Array.isArray(section.items) ? section.items : [];
      roots.push({
        path: `sections.${name}`,
        kind: `section:${name}`,
        label: null,
        children: walkItems(walk, `sections.${name}.items`, items, 0),
      });
    }
  }
  return { roots, truncated: walk.truncated };
}
