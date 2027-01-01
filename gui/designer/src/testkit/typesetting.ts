// What the rows of the typesetting keys offer, for the tests that hold the panel to
// the engine's key catalog: the keys that get a row on an item, and the values a row
// lists, by the names the wire has for them.

import { type StyleSurface, surfaceFields } from '@shojiku/designer-core';
import { offeredValues } from '../panel/engineSupport';
import { COMPOSITES } from '../panel/schema/composites';
import { optionsHere, type SpecOf } from '../panel/schema/scalarControls';
import { styleFields } from '../panel/schema/styleFields';
import { combineOptions } from '../panel/textCombine';

export const TYPESETTING_KEYS = [
  'writingMode',
  'textOrientation',
  'textCombineUpright',
  'lineBreak',
  'textSpacingTrim',
  'hangingPunctuation',
] as const;
export type TypesettingKey = (typeof TYPESETTING_KEYS)[number];

type Capabilities = readonly string[] | undefined;

/** The keys that get a row on a style with none set; without `vertical`, whichever way
 * its text runs. */
export function typesettingKeys(
  surface: StyleSurface,
  capabilities: Capabilities,
  vertical?: boolean,
): readonly TypesettingKey[] {
  const rows = styleFields({ surface, own: {}, capabilities, vertical, special: [] });
  return TYPESETTING_KEYS.filter((key) => rows.some((field) => field.key === key));
}

/** The values the row of `key` lists on an item of `type`, which takes the key. */
export function typesettingOptions(
  key: TypesettingKey,
  capabilities: Capabilities,
  type = 'text',
): readonly string[] {
  const fields = surfaceFields({ kind: 'itemStyle', type }, COMPOSITES);
  const field = fields.find((each) => each.key === key);
  if (field === undefined) {
    throw new Error(`${type} takes no ${key}`);
  }
  const offered =
    key === 'textCombineUpright'
      ? combineOptions(capabilities)
      : offeredValues(capabilities, (field.spec as SpecOf<'enum'>).choice as string);
  return optionsHere(field, offered, '');
}
