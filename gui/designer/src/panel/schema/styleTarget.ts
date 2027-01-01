// The place a `style:` is written, from the path of the node that holds it: where
// its keys and its named styles are, and which surface of the key catalog it is.
// This is the one answer to "which surface is this"; `toolbar/cascade` reads the
// document at it.

import type { ReadFn, StyleSurface } from '@shojiku/designer-core';
import { readRecord } from '../../wire/record';
import { columnKindOf } from '../columnKinds';
import { columnPathInfo } from '../columnsModel';
import { frameOf } from '../frameModel';
import { groupPathInfo } from '../groupModel';
import { hasSpans } from '../itemView';
import { segmentsOf } from '../listEntryPath';
import { ruleTablePath } from '../rowConditionOps';

/** A place that writes a `style:`. */
export interface StyleTarget {
  /** The structural path of the node that is read. An edit names it too, except for
   * `mark`: see `TextMarkRows`. */
  readonly path: string;
  /** The keys under `path` that hold the style. */
  readonly base: readonly string[];
  /** The keys under `path` that hold its named styles; `null` where none can be
   * put on it. */
  readonly names: readonly string[] | null;
  readonly surface: StyleSurface;
}

/** A style a node holds beside its own, or under one of its keys: they have no
 * path of their own, since a path names a map or an entry of a list. */
export type StylePart = 'mark' | 'header' | 'row' | 'alternateRow';

const PARTS: Readonly<Record<StylePart, Omit<StyleTarget, 'path'>>> = {
  mark: { base: ['mark', 'style'], names: ['mark', 'styleNames'], surface: { kind: 'markStyle' } },
  header: {
    base: ['header', 'style'],
    names: ['header', 'styleNames'],
    surface: { kind: 'tableStyle', place: 'header' },
  },
  row: {
    base: ['row', 'style'],
    names: ['row', 'styleNames'],
    surface: { kind: 'tableStyle', place: 'row' },
  },
  alternateRow: {
    base: ['row', 'alternateStyle'],
    names: ['row', 'alternateStyleNames'],
    surface: { kind: 'tableStyle', place: 'alternateRow' },
  },
};

const STYLE = ['style'] as const;
const STYLE_NAMES = ['styleNames'] as const;

/** The keys under a node that hold its own style, or its `part`'s. */
export const styleBase = (part?: StylePart): readonly string[] =>
  part === undefined ? STYLE : PARTS[part].base;

/** The surface of the style the node at `path` holds itself, by the path where
 * that settles it (a hostile column or rule is still one), else by the node. */
function surfaceAt(read: ReadFn, path: string): StyleSurface | null {
  const node = readRecord(read, path);
  if (columnPathInfo(path) !== null) {
    return { kind: 'columnStyle', content: columnKindOf(node) };
  }
  if (groupPathInfo(path) !== null) {
    return { kind: 'tableStyle', place: 'group' };
  }
  if (ruleTablePath(path) !== null) {
    return { kind: 'tableStyle', place: 'rule' };
  }
  if (node === undefined) {
    return null;
  }
  if (frameOf(read, path) !== null) {
    return { kind: 'frameStyle' };
  }
  return itemSurface(node);
}

/** The surface of an item. A type the catalog does not know is one too: the
 * catalog answers it with no key. */
function itemSurface(node: Readonly<Record<string, unknown>>): StyleSurface {
  const type = typeof node.type === 'string' ? node.type : '';
  return type === 'line'
    ? { kind: 'lineStyle' }
    : { kind: 'itemStyle', type, spans: hasSpans(node) };
}

/** The style the node at `path` holds, or its `part`'s. `null` where there is no
 * such node to read; a part is answered whether or not the node has it yet. */
export function styleTarget(read: ReadFn, path: string, part?: StylePart): StyleTarget | null {
  if (segmentsOf(path) === undefined) {
    return null;
  }
  if (part !== undefined) {
    return readRecord(read, path) === undefined ? null : { path, ...PARTS[part] };
  }
  const surface = surfaceAt(read, path);
  if (surface === null) {
    return null;
  }
  return {
    path,
    base: styleBase(),
    names: surface.kind === 'lineStyle' ? null : STYLE_NAMES,
    surface,
  };
}
