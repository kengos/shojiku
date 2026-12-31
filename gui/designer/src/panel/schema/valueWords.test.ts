// Tests for valueWords.ts: a value of a key in the panel's words.

import type { CatalogField } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG } from '../../i18n/catalog';
import { translate } from '../../i18n/render';
import { settingWord, valueWords } from './valueWords';

const t = (key: string) => key;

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
  const COMBINED = { kind: 'composite', name: 'TextCombineUpright' } as const;
  const LENGTH = { kind: 'length', bounds: {}, units: ['mm'] } as const;

  it.each([
    [LENGTH, '3', '3pt'],
    [LENGTH, 3, '3pt'],
    [LENGTH, '4mm', '4mm'],
    [LENGTH, '2em', '2em'],
    // A value the field does not hold is as it is written, without a unit.
    [{ kind: 'length', bounds: { minimum: 0 }, units: ['mm'] }, -5, '-5'],
    [LENGTH, '04', '04'],
    [POINTS, '4mm', '4mm'],
    [POINTS, '3', '3pt'],
    [{ kind: 'sides', scalar: POINTS }, '3', '3pt'],
    [{ kind: 'number', bounds: {} }, '3', '3'],
    [{ kind: 'text' }, '3', '3'],
    [{ kind: 'percent' }, '0.5', '50%'],
    [{ kind: 'percent' }, 0, '0%'],
    [{ kind: 'percent' }, 0.3335, '33.4%'],
    [{ kind: 'percent' }, 1, '100%'],
    [{ kind: 'percent' }, 1.1, '1.1'],
    [{ kind: 'percent' }, -1, '-1'],
    [{ kind: 'percent' }, 1e-7, '1e-7'],
    [{ kind: 'percent' }, '40%', '40%'],
    [{ kind: 'percent' }, 'half', 'half'],
    [{ kind: 'percent' }, '4', '4'],
    [DECORATION, 'underline', 'flow.underline'],
    [DECORATION, 'line_through', 'flow.lineThrough'],
    [DECORATION, 'line_through underline', 'flow.underlinepanel.tableSection.sepflow.lineThrough'],
    [DECORATION, 'none', 'panel.tableSection.none'],
    [DECORATION, 'overline', 'overline'],
    [DECORATION, ' none ', ' none '],
    [COMBINED, { digits: 2 }, 'digits2'],
    [COMBINED, { digits: 2, all: true }, ''],
    [{ kind: 'composite', name: 'ImageFit' }, 'none', 'none'],
    [{ kind: 'boolean' }, true, 'panel.schema.on'],
    [{ kind: 'boolean' }, false, 'panel.schema.off'],
    [POINTS, true, 'panel.schema.on'],
    [POINTS, false, 'panel.schema.off'],
    [{ kind: 'opaque' }, true, 'panel.schema.on'],
    [{ kind: 'opaque' }, 'a', 'a'],
    [{ kind: 'opaque' }, [1], ''],
  ] as const)('gives of %j the value %j as %s', (spec, value, words) => {
    expect(valueWords(t, { shape: 'Style' }, field(spec), value)).toBe(words);
  });

  it('says how an image fits in the words of its own field', () => {
    const fit = { ...field({ kind: 'composite', name: 'ImageFit' }), key: 'fit' };
    const english = (key: string) => translate(DEFAULT_CATALOG, ['en'], key, 'en');
    expect(valueWords(english, { shape: 'Item.image' }, fit, 'cover')).toBe(
      english('panel.fit.cover'),
    );
    expect(english('panel.fit.cover')).toContain('Fill the box');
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
        {
          ...field({ kind: 'sides', scalar: { kind: 'enum', values: ['dashed'] } }),
          key: 'borderStyle',
        },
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
