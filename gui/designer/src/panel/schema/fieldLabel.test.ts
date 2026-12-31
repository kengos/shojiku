import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG } from '../../i18n/catalog';
import { translate } from '../../i18n/render';
import { fieldLabel } from './fieldLabel';

const label = (language: string, key: string, shape = 'Style') =>
  fieldLabel((id) => translate(DEFAULT_CATALOG, [language, 'en'], id, language), shape, key);

describe('fieldLabel', () => {
  it.each([
    ['ja', 'fontSize', '文字サイズ'],
    ['en', 'fontSize', 'Font size'],
    ['ja', 'textGlow', 'textGlow'],
    ['en', 'textGlow', 'textGlow'],
    ['en', 'constructor', 'constructor'],
  ])('names in %s the key %s %s', (language, key, expected) => {
    expect(label(language, key)).toBe(expected);
  });

  it('names a key of a shape that means something else by it on its own', () => {
    expect(label('en', 'format', 'Item.page_number')).toBe('Pattern');
    expect(label('en', 'format', 'Binding')).toBe('Format');
    expect(['color', 'style', 'width'].map((key) => label('en', key, 'LineStyle'))).toEqual([
      'Line color',
      'Line type',
      'Line width',
    ]);
    expect(label('en', 'minHeight', 'RowSpec')).toBe('Minimum height');
    expect(label('en', 'gap', 'Item.repeat_flow')).toBe('Space between cards');
    expect(label('en', 'repeat', 'Band')).toBe('Prints on');
    expect(label('en', 'height', 'Band')).toBe('Height');
    expect(label('en', 'gap', 'Body.flow')).toBe('Space between items');
    expect(label('en', 'orientation', 'PageSpec')).toBe('Orientation');
    expect(['name', 'version'].map((key) => label('en', key, 'Template'))).toEqual([
      'Template name',
      'Template version',
    ]);
    expect(
      ['title', 'description', 'language'].map((key) => label('en', key, 'DocumentMeta')),
    ).toEqual(['Title', 'Description', 'Language']);
    expect(['locale', 'currency'].map((key) => label('en', key, 'TemplateDefaults'))).toEqual([
      'Locale',
      'Currency',
    ]);
    expect(
      ['minWidth', 'maxWidth', 'minHeight', 'maxHeight'].map((key) => label('en', key, 'OptBox')),
    ).toEqual(['Min width', 'Max width', 'Min height', 'Max height']);
  });
});
