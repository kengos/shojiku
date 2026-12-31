// Tests for itemSectionSummaries.ts — the words of the closed decoration sections.

import { describe, expect, it } from 'vitest';
import { choicesSummary, decorationPart, itemTextSummary, textParts } from './itemSectionSummaries';
import { readBand } from './tableStyleModel';

const i18n = {
  locale: 'en',
  t: (key: string, args?: Record<string, unknown>) =>
    args === undefined ? key : `${key}(${Object.values(args).join(',')})`,
};

describe('item section summaries', () => {
  it('names a choice in the reader’s words, else not set', () => {
    expect(choicesSummary(i18n, ['textOverflow'], () => 'shrink')).toBe(
      'style.value.textOverflow.shrink',
    );
    expect(choicesSummary(i18n, ['textOverflow'], () => '')).toBe('panel.tableSection.band.unset');
  });

  it('joins the choices set among several keys, else not set', () => {
    const own: Record<string, string> = { lineBreak: 'strict', writingMode: 'vertical_rl' };
    const keys = ['writingMode', 'textOrientation', 'lineBreak'];
    expect(choicesSummary(i18n, keys, (key) => own[key] ?? '')).toBe(
      ['style.value.writingMode.vertical_rl', 'style.value.lineBreak.strict'].join(
        'panel.tableSection.sep',
      ),
    );
    expect(choicesSummary(i18n, keys, () => '')).toBe('panel.tableSection.band.unset');
  });
});

describe('item text summaries', () => {
  const BAND = readBand({ style: { verticalAlign: 'middle' } });

  it('gives each key of the text its words', () => {
    expect(textParts(i18n, BAND, '2', true).filter(({ words }) => words !== '')).toEqual([
      { key: 'verticalAlign', words: 'style.value.verticalAlign.middle' },
      { key: 'letterSpacing', words: 'panel.field.letterSpacing 2pt' },
    ]);
  });

  it('names the lines a decoration draws, or says that it is none', () => {
    const words = (decoration: string) => decorationPart(i18n, decoration).words;
    const both = ['flow.underline', 'flow.lineThrough'].join('panel.tableSection.sep');
    expect(words('underline line_through')).toBe(both);
    expect(words('none')).toBe('panel.field.textDecoration panel.tableSection.none');
    expect(words('')).toBe('');
  });

  it('joins those of a table, its vertical alignment where the engine has one, else not set', () => {
    expect(itemTextSummary(i18n, BAND, '2', true)).toBe(
      ['style.value.verticalAlign.middle', 'panel.field.letterSpacing 2pt'].join(
        'panel.tableSection.sep',
      ),
    );
    expect(itemTextSummary(i18n, BAND, '2', false)).toBe('panel.field.letterSpacing 2pt');
    expect(itemTextSummary(i18n, readBand({}), '', true)).toBe('panel.tableSection.band.unset');
  });
});
