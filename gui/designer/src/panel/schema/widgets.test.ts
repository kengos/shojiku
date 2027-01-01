// Tests for widgets.ts: what the widget of each kind of text shows. A row writes
// nothing where the display is unchanged, so two texts may not look the same: the
// engine can read them apart. A one-line input drops a line break, so a text with one
// is not shown, whichever key it is in.

import type { CatalogField, FieldSpec } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { shows, widgetFor } from './widgets';
import type { RefOptions, Widget } from './widgetTypes';

const ref = (name: string): FieldSpec => ({ kind: 'ref', ref: name });
const TEXTS: readonly (readonly [string, FieldSpec])[] = [
  ['a text', { kind: 'text' }],
  ['a font', ref('font')],
  ['a locale', ref('locale')],
  ['a currency', ref('currency')],
  ['a language', ref('language')],
  ['a data key', ref('dataKey')],
  ['a format', ref('format')],
  ['a style', ref('style')],
  ['an item', ref('item')],
];
const PICKERS: RefOptions = {
  dataKey: [],
  format: [],
  font: [],
  locale: [],
  currency: [],
  language: [],
};

describe.each([
  ['where the host offers nothing', undefined],
  ['where the host offers names of every kind', PICKERS],
] as const)('the widget of a kind of text, %s', (_, refs) => {
  it.each(TEXTS)('shows %s as it is written, and none with a line break', (_name, spec) => {
    const widget = widgetFor(spec, refs) as Widget;
    const field: CatalogField = {
      key: 'name',
      spec,
      needs: [],
      required: false,
      initial: undefined,
      condition: undefined,
      inert: [],
      below: [],
    };
    const shown = ['a', 'a\n', 'a\r\n', ' a', 'a '].map((value) =>
      shows(widget, field, value) ? widget.decode(value) : 'not shown',
    );
    expect(shown).toEqual(['a', 'not shown', 'not shown', ' a', 'a ']);
  });
});
