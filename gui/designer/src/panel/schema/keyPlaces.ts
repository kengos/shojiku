// Where the panel shows each key of an item, or of a part of one: in an editor
// made for it, or as a row of a section. The engine's catalog says which keys
// there are; what stands where is a matter of editing comfort, so it is written
// here. A key in neither table, such as one the engine has added since, is shown
// in 「その他の設定」.

/** The keys an editor made for them edits, by the shape the keys are of. */
const OWN_EDITORS: ReadonlyMap<string, readonly string[]> = new Map([
  ['Item.text', ['text', 'data', 'bindings', 'spans', 'ruby', 'rubySize', 'mark', 'link']],
  ['Item.image', ['src', 'data', 'bindings', 'link', 'fit']],
  ['Item.qr_code', ['text', 'data', 'bindings', 'errorCorrection']],
  ['Item.page_number', ['format']],
  ['Item.list', ['data', 'text', 'bindings']],
  ['Item.line', ['from', 'to']],
  ['Item.ellipse', ['anchor', 'data']],
  ['Item.checkbox', ['checked', 'data']],
  ['Item.container', ['items']],
  ['Item.repeat', ['data', 'cell', 'grid', 'breakBefore', 'cutMarks']],
  ['Item.repeat_flow', ['data', 'item', 'gap']],
  [
    'Item.char_grid',
    ['text', 'data', 'bindings', 'grid', 'writingMode', 'kinsoku', 'markup', 'rubySize'],
  ],
  [
    'Item.table',
    [
      'data',
      'columns',
      'headerGroups',
      'header',
      'row',
      'autoPageBreak',
      'repeatHeader',
      'keepTogether',
      'emptyBehavior',
      'mergeEmptyCells',
      'cellPadding',
    ],
  ],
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
  ['TableHeaderSpec', ['height', 'visuallyHidden', 'style', 'styleNames']],
]);

/** The keys of `shape` that an editor made for them edits. */
export function ownEditorKeys(shape: string): readonly string[] {
  return OWN_EDITORS.get(shape) ?? [];
}
