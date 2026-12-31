// The name of a catalog-driven field: its label, or the key itself while the
// Designer has no label for it. Its row, its clear button and its other buttons
// say the same one.

import type { Translate } from '../styleLabels';

/** The label of a key whose name means something else in another shape, by
 * `shape.key`. */
const SHAPE_LABELS: ReadonlyMap<string, string> = new Map([
  // A binding's `format` says how to write a value; this one is a line of text.
  ['Item.page_number.format', 'panel.pageFormat'],
  // A `Style`'s `color` is the text's.
  ['LineStyle.color', 'border.penColor'],
  ['LineStyle.style', 'border.penStyle'],
  ['LineStyle.width', 'border.penWidth'],
  // A container's `gap` is between its children.
  ['Item.repeat_flow.gap', 'panel.cards.gap'],
  ['Body.flow.gap', 'panel.body.gap'],
  ['Band.repeat', 'panel.band.repeat'],
  ['Band.height', 'panel.band.height'],
  ['PageSpec.orientation', 'pageSetup.orientation'],
  ['Template.name', 'docMeta.name'],
  ['Template.version', 'docMeta.version'],
  ['DocumentMeta.title', 'docMeta.docTitle'],
  ['DocumentMeta.description', 'docMeta.description'],
  ['DocumentMeta.language', 'docMeta.language'],
  ['TemplateDefaults.locale', 'defaults.locale'],
  ['TemplateDefaults.currency', 'defaults.currency'],
  ['OptBox.minWidth', 'panel.box.minWidth'],
  ['OptBox.maxWidth', 'panel.box.maxWidth'],
  ['OptBox.minHeight', 'panel.box.minHeight'],
  ['OptBox.maxHeight', 'panel.box.maxHeight'],
  // The name its field has while the rows are auto.
  ['RowSpec.minHeight', 'panel.tableSettings.minHeight'],
]);

export function fieldLabel(t: Translate, shape: string, key: string): string {
  const id = SHAPE_LABELS.get(`${shape}.${key}`) ?? `panel.field.${key}`;
  const label = t(id);
  // A string no catalog has reads as its own id.
  return label === id ? key : label;
}
