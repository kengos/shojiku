import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG } from '../../i18n/catalog';
import { translate } from '../../i18n/render';
import { fieldLabel } from './fieldLabel';

const label = (language: string, key: string) =>
  fieldLabel((id) => translate(DEFAULT_CATALOG, [language, 'en'], id, language), key);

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
});
