// Tests for itemSectionSummaries.ts — the words of the closed decoration sections.

import { describe, expect, it } from 'vitest';
import { textParts } from './itemSectionSummaries';
import { readBand } from './tableStyleModel';

const i18n = {
  locale: 'en',
  t: (key: string, args?: Record<string, unknown>) =>
    args === undefined ? key : `${key}(${Object.values(args).join(',')})`,
};

describe('item text summaries', () => {
  const BAND = readBand({ style: { verticalAlign: 'middle' } });

  it('gives each key of the text its words', () => {
    expect(textParts(i18n, BAND, '2').filter(({ words }) => words !== '')).toEqual([
      { key: 'verticalAlign', words: 'style.value.verticalAlign.middle' },
      { key: 'letterSpacing', words: 'panel.field.letterSpacing 2pt' },
    ]);
  });
});
