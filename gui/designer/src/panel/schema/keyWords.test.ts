// Tests for keyWords.ts: the words of one key of one shape.

import type { CatalogField } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG } from '../../i18n/catalog';
import { translate } from '../../i18n/render';
import { choiceWord, emptyWord, helpOf, noteOf, settingWord, valueWords } from './keyWords';

const t = (key: string) => key;

describe('emptyWord', () => {
  it('is auto for the two ruby sizes, 0 for the corners of a style, and else nothing', () => {
    expect(emptyWord(t, 'Item.text', 'rubySize')).toBe('panel.ruby.sizeAuto');
    expect(emptyWord(t, 'Item.char_grid', 'rubySize')).toBe('panel.ruby.sizeAuto');
    expect(emptyWord(t, 'Style', 'borderRadius')).toBe('0');
    expect(emptyWord(t, 'Style', 'letterSpacing')).toBeUndefined();
    expect(emptyWord(t, 'Item.rect', 'borderRadius')).toBeUndefined();
  });
});

describe('noteOf', () => {
  it('explains the last line of a list, and no other key', () => {
    expect(noteOf(t, 'Item.list', 'overflowText')).toBe('panel.overflowText.note');
    expect(noteOf(t, 'Item.list', 'text')).toBeUndefined();
    expect(noteOf(t, 'Item.text', 'overflowText')).toBeUndefined();
  });
});

describe('helpOf', () => {
  const args = (key: string, given?: Record<string, unknown>) =>
    given === undefined ? key : `${key} ${JSON.stringify(given)}`;

  it('has the title of its text where there is one, else one that names the field', () => {
    expect(helpOf(args, 'Item.qr_code', 'errorCorrection')).toEqual({
      title: 'help.errorCorrection.title',
      body: 'help.errorCorrection.body',
    });
    expect(helpOf(args, 'Style', 'borderRadius')?.body).toBe('border.radiusHint');
    expect(helpOf(args, 'Item.page_number', 'format')).toEqual({
      title: 'panel.section.helpLabel {"title":"format"}',
      body: 'panel.pageFormat.hint',
    });
  });

  it('is nothing for the same key of another shape', () => {
    expect(helpOf(t, 'Binding', 'format')).toBeUndefined();
  });
});

const field = (spec: CatalogField['spec']): CatalogField => ({
  key: 'dashes',
  spec,
  needs: [],
  required: false,
  initial: undefined,
  condition: undefined,
  inert: [],
  below: [],
});

describe('valueWords', () => {
  const POINTS = { kind: 'number', bounds: {}, unit: 'pt' } as const;
  const DECORATION = { kind: 'composite', name: 'TextDecoration' } as const;
  const LENGTH = { kind: 'length', bounds: {}, units: ['mm'] } as const;

  it.each([
    [LENGTH, '3', '3pt'],
    [LENGTH, '4mm', '4mm'],
    [POINTS, '3', '3pt'],
    [{ kind: 'sides', scalar: POINTS }, '3', '3pt'],
    [{ kind: 'number', bounds: {} }, '3', '3'],
    [{ kind: 'text' }, '3', '3'],
    [{ kind: 'percent' }, '0.5', '50%'],
    [{ kind: 'percent' }, '4', '4'],
    [DECORATION, 'underline', 'flow.underline'],
    [DECORATION, 'line_through', 'flow.lineThrough'],
    [DECORATION, 'line_through underline', 'flow.underlinepanel.tableSection.sepflow.lineThrough'],
    [DECORATION, 'none', 'panel.tableSection.none'],
    [DECORATION, 'overline', 'overline'],
    [{ kind: 'composite', name: 'ImageFit' }, 'none', 'none'],
    [POINTS, true, 'panel.schema.on'],
    [POINTS, false, 'panel.schema.off'],
  ] as const)('gives of %j the value %j as %s', (spec, value, words) => {
    expect(valueWords(t, { shape: 'Style' }, field(spec), value)).toBe(words);
  });

  it('says a choice in the words of the place, where it has its own', () => {
    const align = { ...field({ kind: 'enum', values: ['left'] }), key: 'textAlign' };
    const wording = (_: unknown, key: string, value: string) => `${key} of paper: ${value}`;
    expect(valueWords(t, { shape: 'Style' }, align, 'left')).toBe('style.value.textAlign.left');
    expect(valueWords(t, { shape: 'Style', wording }, align, 'left')).toBe(
      'textAlign of paper: left',
    );
  });
});

describe('settingWord', () => {
  const length = field({ kind: 'length', bounds: {}, units: ['pt', '%'] });

  it('is the label alone for a value that is no scalar', () => {
    expect(settingWord(t, { shape: 'LineStyle' }, field({ kind: 'text' }), [2, 1])).toBe('dashes');
    expect(settingWord(t, { shape: 'LineStyle' }, length, [2, 1])).toBe('dashes');
  });

  it.each([
    [3, 'dashes 3pt'],
    ['4mm', 'dashes 4mm'],
    ['50%', 'dashes 50%'],
  ])('gives a length its unit: %j', (value, words) => {
    expect(settingWord(t, { shape: 'LineStyle' }, length, value)).toBe(words);
  });

  it.each([
    ['en', 'Border type Dashed', 'Border type On', 'Border type Off'],
    ['ja', '枠線の種類 破線', '枠線の種類 オン', '枠線の種類 オフ'],
    ['zh-cn', '边框类型 虚线', '边框类型 开', '边框类型 关'],
    ['zh-tw', '框線類型 虛線', '框線類型 開', '框線類型 關'],
    ['hi', 'बॉर्डर प्रकार डैश', 'बॉर्डर प्रकार चालू', 'बॉर्डर प्रकार बंद'],
    ['fil', 'Uri ng border Putol-putol', 'Uri ng border Naka-on', 'Uri ng border Naka-off'],
  ] as const)('shows no spelling of the file in %s', (locale, dashed, on, off) => {
    const word = (value: unknown) =>
      settingWord(
        (key, args) => translate(DEFAULT_CATALOG, [locale], key, locale, args),
        { shape: 'Style' },
        { ...field({ kind: 'sides', scalar: { kind: 'text' } }), key: 'borderStyle' },
        value,
      );
    expect([word('dashed'), word(true), word(false)]).toEqual([dashed, on, off]);
    expect(word('wavy')).toMatch(/ wavy$/);
  });

  it('gives a number that is no length none', () => {
    expect(settingWord(t, { shape: 'LineStyle' }, field({ kind: 'number', bounds: {} }), 3)).toBe(
      'dashes 3',
    );
  });
});

describe('choiceWord', () => {
  const text: Readonly<Record<string, string>> = {
    'panel.qr.ec.low': 'L: low',
    'border.style.dashed': 'Dashed',
  };
  const words = (key: string) => text[key] ?? key;

  it('words a choice of its own shape, and spells a value without a word', () => {
    expect(choiceWord(words, 'Item.qr_code', 'errorCorrection', 'low')).toBe('L: low');
    expect(choiceWord(words, 'Item.qr_code', 'errorCorrection', 'top')).toBe('top');
    expect(choiceWord(words, 'LineStyle', 'style', 'dashed')).toBe('Dashed');
  });

  it('words every other key as a style is worded', () => {
    expect(choiceWord(t, 'Style', 'lineBreak', 'strict')).toBe('style.value.lineBreak.strict');
    expect(choiceWord(t, 'Item.rect', 'errorCorrection', 'low')).toBe('low');
  });
});
