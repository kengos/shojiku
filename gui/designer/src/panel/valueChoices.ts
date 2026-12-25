// Which values of a choice an engine takes, for the choices some of whose values
// came later than the key itself: an older engine refuses a document that uses
// one, so a control must not offer it there. The line styles are in
// `borderStyleChoices.ts`; the typesetting keys' in `typesettingModel.ts`.

import { enumValues } from '@shojiku/designer-core';
import { hasCapability } from './itemPanelProps';

/** What a text can do past its box (`textOverflow`), in the engine's order. */
export function textOverflowChoices(
  capabilities: readonly string[] | undefined,
): readonly string[] {
  return enumValues('TextOverflow').filter(
    (value) => value !== 'clip' || hasCapability(capabilities, 'style.textOverflow.clip'),
  );
}

/** The `fit` modes that came with `image.fit.cover_none`. */
const LATER_FITS: ReadonlySet<string> = new Set(['cover', 'none']);

/** The ways an image can fill its box (`fit`), in the engine's order. */
export function fitChoices(capabilities: readonly string[] | undefined): readonly string[] {
  const later = hasCapability(capabilities, 'image.fit.cover_none');
  return enumValues('ImageFit').filter((value) => later || !LATER_FITS.has(value));
}

/** Whether a `textDecoration` can hold an underline and a strikethrough at
 * once. Where it cannot, switching one on switches the other off. */
export function combinedDecorationOffered(capabilities: readonly string[] | undefined): boolean {
  return hasCapability(capabilities, 'style.textDecoration.combined');
}

/** Whether the engine takes `alignItems: baseline`. Only a row lines its
 * children up by it, which is `AlignRow`'s to decide. */
export function baselineOffered(capabilities: readonly string[] | undefined): boolean {
  return hasCapability(capabilities, 'box.alignItems.baseline');
}
