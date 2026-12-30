// What a style section says while it is closed: the values the item itself
// sets, in the words the panel's other sections use.

import type { ReadFn } from '@shojiku/designer-core';
import {
  choicesSummary,
  fillSectionSummary,
  itemTextSummary,
  opacitySummary,
} from './itemSectionSummaries';
import type { StyleSectionId } from './schema/styleSections';
import type { SummaryI18n } from './tableContentSummaries';
import { readBand } from './tableStyleModel';

export interface SummarisedItem {
  readonly read: ReadFn;
  readonly path: string;
  readonly type: string;
  /** The item's own value of a style key, `''` for none. */
  readonly own: (key: string) => string;
  /** Whether a row of the section says that its value cannot be shown. */
  readonly unshown: boolean;
}

/** `keys` are the section's, in display order. */
export function styleSectionSummary(
  i18n: SummaryI18n,
  { read, path, type, own, unshown }: SummarisedItem,
  id: StyleSectionId,
  keys: readonly string[],
): string {
  if (unshown) {
    // In the row's own words: the summaries below would leave the value out, or
    // spell it as if it were in a field.
    return i18n.t('panel.schema.readOnly.value');
  }
  switch (id) {
    case 'text':
      return itemTextSummary(
        i18n,
        readBand(read(path)),
        own('letterSpacing'),
        own('textDecoration'),
      );
    case 'fill':
      return fillSectionSummary(i18n, read, path, type, own('backgroundColor'));
    case 'opacity':
      return opacitySummary(i18n, own('opacity'));
    case 'typesetting':
    case 'overflow':
      return choicesSummary(i18n, keys, own);
  }
}
