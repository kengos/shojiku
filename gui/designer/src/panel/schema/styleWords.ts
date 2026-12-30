// What the `?` of a style's row says about the row itself, beside its value.

import type { PartCascade } from '../../toolbar/effective';
import { styleOptionLabel, type Translate } from '../styleLabels';
import { cascadeOr } from '../valueInEffect';

/** The row shows what the first part of the place reads. Where the heading reads
 * another value, this says which. Nothing is said over a value of the place's own
 * (`own`), which reaches both, nor where either value cannot be told.
 * `initial`: the value the engine starts the key at. */
export function helpFor(
  t: Translate,
  key: string,
  own: string,
  parts: readonly PartCascade[],
  initial: string,
): string | undefined {
  const [shown, heading] = [parts[0], parts.find(({ part }) => part === 'label')].map(
    (part) => part && cascadeOr(part, initial).cascade,
  );
  return own !== '' || !shown || !heading || shown === heading
    ? undefined
    : t('panel.column.labelValue', { value: styleOptionLabel(t, key, heading) });
}
