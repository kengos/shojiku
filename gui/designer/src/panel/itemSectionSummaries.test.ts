// Tests for itemSectionSummaries.ts — the closed decoration sections' one-liners.

import { describe, expect, it } from 'vitest';
import { readBorder } from './borderModel';
import {
  choicesSummary,
  fillSectionSummary,
  fillSummary,
  itemTextSummary,
  opacitySummary,
  strokeSummary,
} from './itemSectionSummaries';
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

  it('joins the fill and a drawn border, else not set', () => {
    const bordered = readBorder(
      (p) => (p === 'x' ? { type: 'text', style: { borderWidth: 1 } } : undefined),
      'x',
    );
    const bare = readBorder((p) => (p === 'x' ? { type: 'text' } : undefined), 'x');
    expect(fillSummary(i18n, '#eeeeee', bordered)).toBe(
      ['panel.tableSection.band.fill(#eeeeee)', 'panel.itemSection.fill.border'].join(
        'panel.tableSection.sep',
      ),
    );
    expect(fillSummary(i18n, '', bare)).toBe('panel.tableSection.band.unset');
    expect(fillSummary(i18n, '#eeeeee', null)).toBe('panel.tableSection.band.fill(#eeeeee)');
  });

  it('shows the opacity as the field does', () => {
    expect(opacitySummary(i18n, '0.4')).toBe('40%');
    expect(opacitySummary(i18n, '')).toBe('panel.tableSection.band.unset');
  });
});

describe('item text and stroke summaries', () => {
  it('adds the item-only text keys to the band parts, vertical alignment included', () => {
    const band = readBand({ style: { verticalAlign: 'middle' } });
    expect(itemTextSummary(i18n, band, '2', 'underline line_through')).toBe(
      [
        'style.value.verticalAlign.middle',
        'panel.field.letterSpacing 2pt',
        'flow.underline',
        'flow.lineThrough',
      ].join('panel.tableSection.sep'),
    );
    expect(itemTextSummary(i18n, readBand({}), '', '')).toBe('panel.tableSection.band.unset');
  });

  it('summarises an outline by its width, its colour and the fill inside it', () => {
    expect(
      strokeSummary(i18n, { width: '2', color: '#112233', others: ['Dashed', 'cap'], fill: '' }),
    ).toBe(['2pt', '#112233', 'Dashed', 'cap'].join('panel.tableSection.sep'));
    expect(strokeSummary(i18n, { width: '', color: '', others: [], fill: '#eeeeee' })).toBe(
      'panel.tableSection.band.fill(#eeeeee)',
    );
    expect(strokeSummary(i18n, { width: '', color: '', others: [], fill: '' })).toBe(
      'panel.tableSection.band.unset',
    );
  });

  it('leaves the ruling of a char_grid, which has a section of its own, out of its fill', () => {
    const read = () => ({ type: 'char_grid', style: { borderWidth: 2 } });
    expect(fillSectionSummary(i18n, read, 'g', 'rect', '')).toBe('panel.itemSection.fill.border');
    expect(fillSectionSummary(i18n, read, 'g', 'char_grid', '')).toBe(
      'panel.tableSection.band.unset',
    );
  });
});
