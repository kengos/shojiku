// The rows of the values compared with data, and of the data items' own rules
// (the definitions file). A data item shows only the rules its type takes, so
// each row's item has the type the rule is for.

import { type Entry, ITEM, itemDocument } from './entry';

const values: readonly Entry[] = [
  {
    key: 'VisibleBinding.equals',
    field: 'shown when',
    screen: 'panel',
    document: itemDocument('{ type: text, text: a, visible: { key: n } }'),
    select: ITEM,
    input: 'Shown when the value is',
    at: { path: ITEM, keys: ['visible', 'equals'] },
  },
  {
    key: 'MarkBinding.equals',
    field: 'marked when',
    screen: 'panel',
    document: itemDocument('{ type: checkbox, data: { key: n } }'),
    select: ITEM,
    input: 'Ticked when the value is',
    at: { path: ITEM, keys: ['data', 'equals'] },
  },
  {
    key: 'MarkBinding.equals',
    field: 'row rule',
    screen: 'panel',
    document: itemDocument(
      '{ type: table, data: { key: rows }, row: { conditionalStyles: [{ when: { key: n } }] }, columns: [] }',
    ),
    select: ITEM,
    open: ['Style', 'Conditional formatting', 'When n is 7'],
    input: 'When the value is',
    at: { path: `${ITEM}.row.conditionalStyles[0]`, keys: ['when', 'equals'] },
  },
];

/** A rule of the data item `n`, whose schema is `item`. */
function rule(key: string, field: string, item: string, input: string): Entry {
  return {
    key: `Schema.${key}`,
    field,
    screen: 'data',
    document: `type: object\nproperties:\n  n: { ${item} }\n`,
    select: 'n',
    input,
    at: { keys: ['properties', 'n', key] },
  };
}

/** One of the data item's choices, the first one of `members`. */
function choice(field: string, members: string, input = 'Data value of “7”'): Entry {
  const item = `type: number, enum: [${members}]`;
  const at = { path: 'properties.n.enum[0]', keys: [] };
  return { ...rule('enum[]', field, item, input), at };
}

const rules: readonly Entry[] = [
  rule('minimum', 'data item range', 'type: number', 'Value range: minimum'),
  rule('maximum', 'data item range', 'type: number', 'Value range: maximum'),
  rule('minLength', 'data item range', 'type: string', 'Length range: minimum'),
  rule('maxLength', 'data item range', 'type: string', 'Length range: maximum'),
  rule('minItems', 'data item range', 'type: array', 'Count range: minimum'),
  rule('maxItems', 'data item range', 'type: array', 'Count range: maximum'),
  rule('precision', 'data item decimals', 'type: number, format: percentage', 'Decimal places'),
  rule('example', 'data item example, a number', 'type: number', 'Example for generated samples'),
];

const choices: readonly Entry[] = [
  choice('data item choice', '7, 9'),
  {
    ...choice('data item choice with a label', '{ value: 7, label: a }, 9'),
    key: 'LabeledEnumValue.value',
    at: { path: 'properties.n.enum[0]', keys: ['value'] },
  },
  { ...choice('new choice', '', 'Data value'), gesture: { press: 'Add this choice' } },
];

export const DATA_ENTRIES: readonly Entry[] = [...values, ...rules, ...choices];
