// A box's `padding` or `margin` — the two EDGE keys — as one all-sides value
// plus four per-side values, read the way the wire spells them.
//
// The wire (`engine/core/src/edges.rs`) takes a bare number (every side, in pt)
// or a `{ top, right, bottom, left }` map whose sides are numbers or length
// strings (`pt`/`mm`/`cm`/`in`/`%`/`em`/`rem`); an unset side is 0. The two
// keys differ in exactly two ways, which is what `EdgeRules` carries: a margin
// may be negative and a padding may not, and a margin side may be `auto` —
// meaningful only where the item's owner distributes free space, so the caller
// decides which sides offer it.
//
// This module is what the DOCUMENT says (the view, the rules, the ▲▼ step);
// `edgeOps` is what a field AUTHORS. Side values are shown VERBATIM — there is
// no unit conversion, so a tab-through can never rewrite an authored length.

import { type FieldBounds, keyBounds, keyUnits } from '@shojiku/designer-core';
import { readLength, stepLength } from '../canvas/lengths';
import { isRecord } from '../wire/record';
import { shapeDefault } from './engineDefaults';
import { boundedStart } from './schema/boundedStep';
import { inBounds } from './schema/entries';

export type EdgeKey = 'padding' | 'margin';

/** The two in the order of their fields. */
export const EDGE_KEYS: readonly EdgeKey[] = ['padding', 'margin'];

export type EdgeSide = 'top' | 'right' | 'bottom' | 'left';

/** The four sides in wire order. */
export const EDGE_SIDES: readonly EdgeSide[] = ['top', 'right', 'bottom', 'left'];

/** What the key admits at this item. */
export interface EdgeRules {
  /** The sides on which `auto` does something here (a margin in a flow body
   * or a flex/grid owner); empty for a padding. */
  readonly auto: ReadonlySet<EdgeSide>;
  /** The sides the engine honours here — all four, or left/right for a table
   * in the flow body. */
  readonly sides: readonly EdgeSide[];
}

/** `none`: unset, or a null. `uniform`: one number on every side. `perSide`: a map.
 * `other`: something a document can carry that neither form reads (a string,
 * a hostile value) — shown as unset, replaced by the next edit. */
export type EdgeMode = 'none' | 'uniform' | 'perSide' | 'other';

export interface EdgeView {
  readonly mode: EdgeMode;
  /** The all-sides numeral, or `''` when the sides differ. */
  readonly uniform: string;
  /** Each side as authored (`''` = unset, which the wire reads as 0). */
  readonly sides: Readonly<Record<EdgeSide, string>>;
}

/** A value longer than this is refused rather than written (a hostile paste). */
export const MAX_EDGE_CHARS = 16;

const EMPTY_SIDES: Readonly<Record<EdgeSide, string>> = {
  top: '',
  right: '',
  bottom: '',
  left: '',
};

function sideText(value: unknown): string {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  return typeof value === 'string' ? value : '';
}

/** Read `box.<key>` off an item (or frame) node. Own-property reads only, so a
 * document's `__proto__` side never resolves to an inherited value. */
export function readEdge(node: unknown, key: EdgeKey): EdgeView {
  const box = isRecord(node) ? node.box : undefined;
  const raw = isRecord(box) && Object.hasOwn(box, key) ? box[key] : undefined;
  if (raw === undefined || raw === null) {
    return { mode: 'none', uniform: '', sides: EMPTY_SIDES };
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const text = String(raw);
    return {
      mode: 'uniform',
      uniform: text,
      sides: { top: text, right: text, bottom: text, left: text },
    };
  }
  if (!isRecord(raw)) {
    return { mode: 'other', uniform: '', sides: EMPTY_SIDES };
  }
  const sides = {
    top: Object.hasOwn(raw, 'top') ? sideText(raw.top) : '',
    right: Object.hasOwn(raw, 'right') ? sideText(raw.right) : '',
    bottom: Object.hasOwn(raw, 'bottom') ? sideText(raw.bottom) : '',
    left: Object.hasOwn(raw, 'left') ? sideText(raw.left) : '',
  };
  return { mode: 'perSide', uniform: '', sides };
}

/** What the all-sides field means while it is empty. */
export function unsetEdge(key: EdgeKey): string {
  return shapeDefault('OptBox', key);
}

/** The catalog shape whose per-side map a key is written in. */
const SIDES_SHAPE: Readonly<Record<EdgeKey, string>> = {
  margin: 'EdgeMapRepr',
  padding: 'InsetSpec',
};

/** What one side means while it is empty: its own default beside other authored
 * sides, else the whole key's. */
export function unsetSide(key: EdgeKey, view: EdgeView, side: EdgeSide): string {
  return view.mode === 'perSide' ? shapeDefault(SIDES_SHAPE[key], side) : unsetEdge(key);
}

/** Whether ▲▼ can move the all-sides value: not while the sides differ, nor
 * over a value the editor cannot read. */
export function uniformSteppable(view: EdgeView): boolean {
  return view.mode !== 'perSide' && view.mode !== 'other';
}

/** Whether ▲▼ can move a value: unset, or an absolute length — a bare
 * number or a `pt`/`mm`/`cm`/`in` one, stepped in its own unit. A relative
 * length (`%`, `em`, `rem`) and `auto` cannot be stepped by points. */
export function edgeSteppable(text: string): boolean {
  return text === '' || readLength(text) !== null;
}

/** The range of the all-sides number: a margin may be negative, a padding not. */
export function uniformBounds(key: EdgeKey): FieldBounds {
  return keyBounds('OptBox', key);
}

/** The range of one side. */
export function sideBounds(key: EdgeKey, side: EdgeSide): FieldBounds {
  return keyBounds(SIDES_SHAPE[key], side);
}

/** The units of one side. */
export function sideUnits(key: EdgeKey, side: EdgeSide): readonly string[] {
  return keyUnits(SIDES_SHAPE[key], side);
}

/** The entry one ▲▼ click produces from `text` (unset = 0): a point, in the value's
 * own unit. ▼ stops at the lower end of the range, such as a padding's 0. `null` when
 * the value cannot be stepped, the click would not move it or would pass the range. */
export function steppedEdge(text: string, dir: number, bounds: FieldBounds): string | null {
  const base = boundedStart(text === '' ? '0' : text, bounds);
  const current = readLength(base);
  const next = stepLength(base, dir, 1);
  const reached = readLength(next);
  if (current === null || reached === null) {
    return null;
  }
  const { minimum = Number.NEGATIVE_INFINITY } = bounds;
  if (reached.pt < minimum) {
    return current.pt > minimum ? String(minimum) : null;
  }
  return reached.pt === current.pt || !inBounds(reached.pt, bounds) ? null : String(next);
}
