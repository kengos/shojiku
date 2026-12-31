// Tests for keyWords.ts: the words of one key of one shape.

import type { CatalogField } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { choiceWord, emptyWord, helpOf, noteOf, settingWord } from './keyWords';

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

describe('settingWord', () => {
  it('is the label alone for a value that is no scalar', () => {
    const field: CatalogField = {
      key: 'dashes',
      spec: { kind: 'text' },
      needs: [],
      required: false,
      initial: undefined,
      condition: undefined,
      inert: [],
      below: [],
    };
    expect(settingWord(t, 'LineStyle', field, [2, 1])).toBe('dashes');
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
