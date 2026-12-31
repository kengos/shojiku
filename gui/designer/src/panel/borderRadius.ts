// The `borderRadius` property, end to end. It resolves through the same
// non-inherited cascade as the per-side keys (own > named styles, asked of
// `toolbar/styledNode`) but is ONE authored length rather than a
// scalar-or-map, so it sits outside the per-side keys and outside the pen —
// and its AUTHORED FORM is load-bearing: `50%` must round-trip as `50%`.

import { keyBounds, type Op, type ReadFn } from '@shojiku/designer-core';
import { namedValue, ownValue, styledNode } from '../toolbar/styledNode';
import { readRecord } from '../wire/record';
import type { RadiusView } from './borderTypes';
import { keyLengthOp, stepNumeral } from './model';
import { boundedStart } from './schema/boundedStep';
import { stepOf } from './schema/steps';

/** The wire key this module owns. */
const BORDER_RADIUS_KEY = 'borderRadius';

/** The same key in the engine's key catalog. */
const RADIUS = { shape: 'Style', key: BORDER_RADIUS_KEY } as const;

/** A `borderRadius` wire value as the author wrote it: a bare number is pt and
 * shows as the numeral, a string keeps its unit verbatim. Anything else
 * (map, array, boolean) is not a length and reads as unset. */
function radiusText(raw: unknown): string {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? String(raw) : '';
  }
  return typeof raw === 'string' ? raw : '';
}

/** Resolve `borderRadius` for the item at `path`. */
export function readRadius(read: ReadFn, path: string): RadiusView {
  const node = styledNode(readRecord(read, path));
  const registry = readRecord(read, 'styles') ?? {};
  const ownRaw = ownValue(node, BORDER_RADIUS_KEY);
  if (ownRaw !== undefined) {
    return {
      effective: radiusText(ownRaw),
      origin: 'own',
      styleName: '',
      ownPresent: true,
    };
  }
  const named = namedValue(node, registry, BORDER_RADIUS_KEY);
  if (named !== null) {
    return {
      effective: radiusText(named.raw),
      origin: 'style',
      styleName: named.styleName,
      ownPresent: false,
    };
  }
  return { effective: '', origin: 'unset', styleName: '', ownPresent: false };
}

/** Ops for a new `borderRadius`, or `[]` when nothing must change.
 *
 * The comparison is against the cascade-EFFECTIVE authored text, so a
 * commit that types back what the field already showed writes nothing — the
 * commit-on-blur identity rule that keeps a tab-through from rewriting an
 * inherited `50%` as an own `50`. Clearing the field removes the own key. A
 * radius the engine refuses writes nothing. */
export function radiusOps(path: string, radius: RadiusView, next: string): Op[] {
  const text = next.trim();
  if (text === radius.effective) {
    return [];
  }
  const keys = ['style', BORDER_RADIUS_KEY];
  if (text === '') {
    // Clearing a radius a NAMED STYLE supplies must author an explicit 0:
    // removing the own key would fall back to the style's rounding, so the
    // field would snap straight back to the value the user just cleared
    // (the same cascade-override rule the width uses).
    // Only 'own' or 'style' reach here: an 'unset' radius has an empty
    // effective value, which the equality check above already returned on.
    return radius.origin === 'style'
      ? [{ op: 'setScalar', path, keys, value: 0 }]
      : [{ op: 'removeKey', path, keys }];
  }
  const op = keyLengthOp(path, ['style'], RADIUS, text);
  return op === null ? [] : [op];
}

/** Whether a ▲▼ click can move the text: a bare numeral, or an empty field (whose
 * unset meaning is the 0 its placeholder shows). A `50%` / `4mm` value stays
 * typeable but unsteppable — stepping must never rewrite the author's unit. */
function isRadiusSteppable(text: string): boolean {
  const trimmed = text.trim();
  return trimmed === '' || /^-?\d+(\.\d+)?$/.test(trimmed);
}

/** Ops for one ▲▼ click on a bare-numeral radius, keeping its decimals and
 * clamped at 0. An empty field steps from 0 (its placeholder), so the first ▲
 * authors `1`; one past the engine's range steps from its end. `[]` where the
 * click would write nothing, and its button is off. */
export function radiusStepOps(path: string, radius: RadiusView, dir: 1 | -1): Op[] {
  if (!isRadiusSteppable(radius.effective)) {
    return [];
  }
  // `stepNumeral` reads an empty text as 0.
  const start = boundedStart(radius.effective, keyBounds('Style', BORDER_RADIUS_KEY));
  const next = stepNumeral(start, dir * stepOf('Style', BORDER_RADIUS_KEY));
  return next === null ? [] : radiusOps(path, radius, String(Math.max(0, Number(next))));
}
