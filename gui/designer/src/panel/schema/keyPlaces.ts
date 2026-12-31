// Where the panel shows each key of an object: of an item, of a part of one, such as
// its `box`, of a band, of the body, of the page, of the template or of its document
// info or defaults. Each is in an editor made for it, or a row of a section. The
// engine's catalog says which keys there are; what stands where is a matter of editing
// comfort, so it is written here. A key in neither table, such as one the engine has
// added since, is shown in 「その他の設定」.

/** The keys an editor made for them edits, by the shape the keys are of. */
const OWN_EDITORS: ReadonlyMap<string, readonly string[]> = new Map([
  ['Item.text', ['text', 'data', 'bindings', 'spans', 'ruby', 'mark', 'link']],
  ['Item.image', ['src', 'data', 'bindings', 'link']],
  ['Item.qr_code', ['text', 'data', 'bindings']],
  ['Item.list', ['data', 'text', 'bindings']],
  ['Item.line', ['from', 'to']],
  ['Item.ellipse', ['anchor', 'data']],
  ['Item.checkbox', ['checked', 'data']],
  ['Item.container', ['items']],
  ['Item.repeat', ['data', 'cell', 'grid']],
  ['Item.repeat_flow', ['data', 'item']],
  ['Item.char_grid', ['text', 'data', 'bindings', 'grid']],
  ['Item.table', ['data', 'columns', 'headerGroups', 'header', 'row']],
  [
    'RowSpec',
    [
      'height',
      'minHeight',
      'style',
      'styleNames',
      'alternateStyle',
      'alternateStyleNames',
      'conditionalStyles',
    ],
  ],
  ['TableHeaderSpec', ['height', 'style', 'styleNames']],
  [
    'OptBox',
    [
      'x',
      'y',
      'w',
      'h',
      'margin',
      'padding',
      'type',
      'direction',
      'gap',
      'columnGap',
      'rowGap',
      'alignItems',
      'justifyContent',
      'columns',
      'rows',
      'columnSpan',
      'rowSpan',
      'flexGrow',
      'flexBasis',
    ],
  ],
  ['Band', ['items']],
  ['Body.flow', ['type', 'box', 'items']],
  ['Body.absolute', ['type', 'items']],
  ['PageSpec', ['size', 'margin']],
  ['Template', ['document', 'page', 'defaults', 'styles', 'formats', 'sections']],
  ['DocumentMeta', ['keywords', 'authors']],
  ['TemplateDefaults', ['style', 'formats']],
]);

/** The rows that stand in a section of the panel, by shape and section, in the
 * order they are shown. */
const SECTION_ROWS = new Map<string, Readonly<Record<string, readonly string[]>>>([
  ['Item.text', { ruby: ['rubySize'] }],
  ['Item.image', { content: ['fit'] }],
  ['Item.qr_code', { content: ['errorCorrection'] }],
  ['Item.page_number', { content: ['format'] }],
  ['Item.repeat', { grid: ['breakBefore', 'cutMarks'] }],
  ['Item.repeat_flow', { content: ['gap'] }],
  ['Item.char_grid', { content: ['markup'], grid: ['writingMode'], ink: ['rubySize', 'kinsoku'] }],
  [
    'Item.table',
    {
      rows: ['cellPadding'],
      pages: ['autoPageBreak', 'repeatHeader', 'keepTogether'],
      empty: ['emptyBehavior', 'mergeEmptyCells'],
    },
  ],
  ['TableHeaderSpec', { style: ['visuallyHidden'] }],
  ['OptBox', { limits: ['minWidth', 'maxWidth', 'minHeight', 'maxHeight'] }],
  ['Band', { band: ['repeat', 'height'] }],
  ['Body.flow', { flow: ['gap'] }],
  ['PageSpec', { paper: ['orientation'] }],
  ['Template', { identity: ['name', 'version'] }],
  ['DocumentMeta', { about: ['title', 'description'], language: ['language'] }],
  ['TemplateDefaults', { locale: ['locale'], currency: ['currency'] }],
]);

/** The rows whose control needs the full width, by `shape.key`: a select cuts the
 * words of the choice it shows, a long label beside a field takes three lines, and a
 * name or a sentence is longer than the field beside its label. By key, so that a row
 * stays where it is in every language and with every value. */
const WIDE_ROWS: ReadonlySet<string> = new Set([
  'Item.qr_code.errorCorrection',
  'Item.table.emptyBehavior',
  'Item.repeat.breakBefore',
  'Item.repeat_flow.gap',
  'Item.char_grid.writingMode',
  'Item.char_grid.kinsoku',
  'Item.char_grid.markup',
  'Style.textOverflow',
  'Style.textOrientation',
  'Style.textCombineUpright',
  'Style.lineBreak',
  'Style.textSpacingTrim',
  'Style.hangingPunctuation',
  'Band.repeat',
  'Body.flow.gap',
  'PageSpec.orientation',
  'Template.name',
  'Template.version',
  'DocumentMeta.title',
  'DocumentMeta.description',
]);

/** The keys of `shape` that an editor made for them edits. */
export function ownEditorKeys(shape: string): readonly string[] {
  return OWN_EDITORS.get(shape) ?? [];
}

/** The keys of `shape` shown as rows in each section. */
export function sectionKeys(shape: string): Readonly<Record<string, readonly string[]>> {
  return SECTION_ROWS.get(shape) ?? {};
}

/** Whether the row of `key` of `shape` has its control below the label, at full
 * width, whatever its kind. */
export function wideRow(shape: string, key: string): boolean {
  return WIDE_ROWS.has(`${shape}.${key}`);
}
