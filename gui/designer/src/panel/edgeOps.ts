// What the padding and margin fields AUTHOR (`edgeModel` is what the document
// says): one side of a map as a targeted leaf op so its siblings stay
// byte-exact; the all-sides number expanded into a map in ONE batch when a
// single side changes; the all-sides field's one number over any form. Every
// entry outside the wire's grammar — a negative padding, `auto` where the
// owner ignores it, a unit the engine lacks — is refused (`null`).

import type { Op } from '@shojiku/designer-core';
import { type BoxTarget, removeBoxKeyOp } from './boxTarget';
import {
  EDGE_SIDES,
  type EdgeKey,
  type EdgeRules,
  type EdgeSide,
  type EdgeView,
  MAX_EDGE_CHARS,
  sideBounds,
  sideUnits,
  steppedEdge,
  uniformBounds,
  unsetEdge,
  unsetSide,
} from './edgeModel';
import { lengthEntry } from './schema/entries';

/** A typed side value as the wire value it authors, or `null` to refuse it.
 * `''` is not handled here — clearing is its own branch. */
function sideValue(
  text: string,
  key: EdgeKey,
  side: EdgeSide,
  rules: EdgeRules,
): number | string | null {
  if (text.length > MAX_EDGE_CHARS) {
    return null;
  }
  if (text === 'auto') {
    return rules.auto.has(side) ? 'auto' : null;
  }
  return lengthEntry(text, sideBounds(key, side), sideUnits(key, side)) ?? null;
}

/** The ops for a committed entry on one side. A map gets a leaf op; an
 * all-sides number is expanded into a map holding its value on the other
 * sides that do something here; an unset key (or an unreadable one) becomes a
 * one-side map, the other sides left unset — which the wire reads as 0, the
 * value they already had. Clearing the last authored side removes the key.
 * `null` = no edit. */
export function edgeSideOps(
  box: BoxTarget,
  key: EdgeKey,
  view: EdgeView,
  side: EdgeSide,
  entry: string,
  rules: EdgeRules,
): Op[] | null {
  const text = entry.trim();
  if (text === view.sides[side]) {
    return null;
  }
  const { path } = box;
  const keys = [...box.base, key];
  // The all-sides number on the other sides that do something here, with the edited one.
  const spread = (edited?: number | string): Op => {
    const map: Record<string, number | string> = {};
    for (const other of EDGE_SIDES) {
      if (other === side) {
        if (edited !== undefined) {
          map[other] = edited;
        }
      } else if (view.mode === 'uniform' && rules.sides.includes(other)) {
        map[other] = Number(view.uniform);
      }
    }
    return { op: 'putValue', path, keys, value: map };
  };
  if (text === '') {
    if (view.mode !== 'perSide') {
      return [spread()];
    }
    const alone = EDGE_SIDES.every((other) => other === side || view.sides[other] === '');
    return [alone ? removeBoxKeyOp(box, key) : removeBoxKeyOp(box, key, side)];
  }
  const value = sideValue(text, key, side, rules);
  if (value === null) {
    return null;
  }
  return view.mode === 'perSide'
    ? [{ op: 'setScalar', path, keys: [...keys, side], value }]
    : [spread(value)];
}

/** The ops for the all-sides field: a bare numeral (signed for a margin) sets
 * the key to one number, replacing whatever form it had; empty removes it. */
export function edgeUniformOps(
  box: BoxTarget,
  key: EdgeKey,
  view: EdgeView,
  entry: string,
): Op[] | null {
  const text = entry.trim();
  const { path } = box;
  const keys = [...box.base, key];
  if (text === '') {
    return view.mode === 'none' ? null : [removeBoxKeyOp(box, key)];
  }
  if (text === view.uniform || text.length > MAX_EDGE_CHARS) {
    return null;
  }
  // The all-sides number is in points and takes no unit.
  const value = lengthEntry(text, uniformBounds(key), []) ?? null;
  return value === null ? null : [{ op: 'setScalar', path, keys, value }];
}

/** One ▲▼ click on a side: the stepped entry through the same commit rules. */
export function edgeSideStepOps(
  box: BoxTarget,
  key: EdgeKey,
  view: EdgeView,
  side: EdgeSide,
  dir: number,
  rules: EdgeRules,
): Op[] | null {
  const next = steppedEdge(
    view.sides[side] || unsetSide(key, view, side),
    dir,
    sideBounds(key, side),
  );
  return next === null ? null : edgeSideOps(box, key, view, side, next, rules);
}

/** One ▲▼ click on the all-sides field. */
export function edgeUniformStepOps(
  box: BoxTarget,
  key: EdgeKey,
  view: EdgeView,
  dir: number,
): Op[] | null {
  const next = steppedEdge(view.uniform || unsetEdge(key), dir, uniformBounds(key));
  return next === null ? null : edgeUniformOps(box, key, view, next);
}
