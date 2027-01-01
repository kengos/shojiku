// The style keys the format toolbar edits, as data. A leaf module (it reads only the
// engine's key catalog): the toolbar, the text fragment inspector, the style-capture
// flow, the samples of a style and the defaults the cascade falls back to read this ONE
// table, so the widget kind and the enum vocabulary can never drift between them. The
// rows of a style are drawn from the key catalog, not from here.

import { enumValues } from '@shojiku/designer-core';

/** One of those keys. `kind` picks the field widget; `options` lists the enum choices
 * for a select, read from the engine's key catalog when a field is drawn. */
export interface StyleFieldSpec {
  readonly key: string;
  readonly labelKey: string;
  readonly kind: 'length' | 'number' | 'text' | 'select';
  /** Enum choices for a `select`; empty for the other kinds (kept non-optional
   * so a consumer never needs a `?? []` fallback that could go uncovered). */
  readonly options: readonly string[];
}

export const STYLE_FIELDS: readonly StyleFieldSpec[] = [
  { key: 'fontSize', labelKey: 'panel.field.fontSize', kind: 'length', options: [] },
  { key: 'fontFamily', labelKey: 'panel.field.fontFamily', kind: 'text', options: [] },
  {
    key: 'fontWeight',
    labelKey: 'panel.field.fontWeight',
    kind: 'select',
    get options() {
      return enumValues('FontWeight');
    },
  },
  {
    key: 'fontStyle',
    labelKey: 'panel.field.fontStyle',
    kind: 'select',
    get options() {
      return enumValues('FontStyle');
    },
  },
  {
    key: 'textAlign',
    labelKey: 'panel.field.textAlign',
    kind: 'select',
    get options() {
      return enumValues('TextAlign');
    },
  },
  { key: 'lineHeight', labelKey: 'panel.field.lineHeight', kind: 'number', options: [] },
  { key: 'color', labelKey: 'panel.field.color', kind: 'text', options: [] },
  { key: 'backgroundColor', labelKey: 'panel.field.backgroundColor', kind: 'text', options: [] },
];
