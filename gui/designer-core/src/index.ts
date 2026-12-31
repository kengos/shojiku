// Public surface of designer-core.

export { styleKeyBelow } from './catalog/below';
export { type Below, itemTypes, type StyleKeyCondition } from './catalog/defs';
export {
  decorationOnly,
  ignoresPadding,
  inertValues,
  notInherited,
  styleKeyCondition,
} from './catalog/effects';
export { enumValues } from './catalog/enumValues';
export type { CatalogField, FieldBounds, FieldSpec } from './catalog/fieldKinds';
export type { CompositeNames } from './catalog/fieldSpec';
export {
  itemStyleInitial,
  keyInitial,
  lineStyleInitial,
  surfaceInitial,
  textMarkInitialOverrides,
} from './catalog/initials';
export { type ItemKeyFacts, itemKeyFacts } from './catalog/itemKey';
export { keyBounds, keyLimit, maxCells } from './catalog/limits';
export {
  itemStyleKeys,
  itemTakesStyle,
  type StyleKeyFacts,
  spanStyleKeys,
  styleKeyFacts,
  styleKeys,
} from './catalog/style';
export type { StyleSurface } from './catalog/styleSurface';
export { styleKeyNeeds, surfaceNeeds, valueNeeds } from './catalog/support';
export { type CatalogSurface, surfaceFields, surfaceKeys, surfaceShape } from './catalog/surface';
export { keyUnits } from './catalog/units';
export {
  clampTemplateMaxBytes,
  MAX_ALIAS_COUNT,
  MAX_TEMPLATE_BYTES,
  MAX_TEMPLATE_BYTES_CEILING,
  parseTemplate,
  readNode,
  readTemplate,
  serializeTemplate,
  TemplateParseError,
} from './document';
export {
  type BatchResult,
  Editor,
  type EditorChange,
  type EditorChangeSource,
  type EditorListener,
  type EditorOptions,
  type EditorStep,
  MAX_BATCH_OPS,
  type ReadFn,
} from './editor';
export { MAX_HISTORY, MAX_HISTORY_BYTES, trimHistory } from './history';
export type { Op, OpError, OpErrorCode, OpResult, ScalarValue, SnippetValue } from './ops';
export {
  applyOp,
  isSnippetValue,
  MAX_KEY_DEPTH,
  MAX_SNIPPET_DEPTH,
  MAX_SNIPPET_NODES,
  MAX_STRING_VALUES,
} from './ops';
export type { PathSegment } from './path';
export { formatPath, PathSyntaxError, parsePath, toYamlPath } from './path';
export type * from './wire';
