// Which values of a choice an engine takes, for the choices some of whose values
// came later than the key itself: an older engine refuses a document that uses
// one, so a control must not offer it there. Which capability a value needs is
// read from the engine's key catalog. The line styles are in
// `borderStyleChoices.ts`; the typesetting keys' in `typesettingModel.ts`.

import { enumValues, valueNeeds } from '@shojiku/designer-core';
import { supports } from './engineSupport';

/** What a text can do past its box (`textOverflow`), in the engine's order. */
export function textOverflowChoices(
  capabilities: readonly string[] | undefined,
): readonly string[] {
  return enumValues('TextOverflow').filter((value) =>
    supports(capabilities, valueNeeds('TextOverflow', value)),
  );
}

/** The ways an image can fill its box (`fit`), in the engine's order. */
export function fitChoices(capabilities: readonly string[] | undefined): readonly string[] {
  return enumValues('ImageFit').filter((value) =>
    supports(capabilities, valueNeeds('ImageFit', value)),
  );
}

/** Whether a `textDecoration` can hold an underline and a strikethrough at
 * once. Where it cannot, switching one on switches the other off. */
export function combinedDecorationOffered(capabilities: readonly string[] | undefined): boolean {
  return supports(capabilities, valueNeeds('TextDecoration', 'underline line_through'));
}

/** Whether the engine takes `alignItems: baseline`. Only a row lines its
 * children up by it, which is `AlignRow`'s to decide. */
export function baselineOffered(capabilities: readonly string[] | undefined): boolean {
  return supports(capabilities, valueNeeds('AlignItems', 'baseline'));
}
