// What one field writes for the display it is left in: an edit of its key, a
// removal, or nothing when the display does not move the value.

import type { CatalogField } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { COMPOSITES } from './composites';
import { fieldChange } from './fieldChange';
import { MEASURE, PERCENT } from './numericControls';
import { BOOLEAN, ENUM, TEXT } from './scalarControls';
import type { Shown, Widget } from './widgetTypes';

function field(key: string, spec: CatalogField['spec'], required = false): CatalogField {
  return { key, spec, capability: undefined, required, initial: undefined };
}

const SPACING = field('letterSpacing', { kind: 'length', bounds: { maximum: 1000 } });
const OPACITY = field('opacity', { kind: 'percent' });
const WEIGHT = field('fontWeight', { kind: 'enum', values: ['normal', 'bold'] });
const KEY = field('key', { kind: 'text' }, true);
const LINES = field('textDecoration', { kind: 'composite', name: 'TextDecoration' });
const DECORATION = COMPOSITES.get('TextDecoration') as Widget;

describe('fieldChange', () => {
  const cases: readonly [string, CatalogField, Widget, unknown, Shown, unknown][] = [
    ['a typed length over none', SPACING, MEASURE, undefined, '12', { value: 12 }],
    ['a typed length over another', SPACING, MEASURE, 12, '13', { value: 13 }],
    ['an emptied length', SPACING, MEASURE, 12, '', { value: undefined }],
    ['an emptied length over none', SPACING, MEASURE, undefined, '', null],
    ['text that is no length', SPACING, MEASURE, 12, 'abc', null],
    ['a length past the bound', SPACING, MEASURE, 12, '5000', null],
    ['the same length', SPACING, MEASURE, 12, '12', null],
    ['a percentage shown rounded', OPACITY, PERCENT, 0.12345, '12.3', null],
    ['a picked option', WEIGHT, ENUM, undefined, 'bold', { value: 'bold' }],
    ['the option already set', WEIGHT, ENUM, 'bold', 'bold', null],
    ['the unset row', WEIGHT, ENUM, 'bold', '', { value: undefined }],
    ['a number typed as it is shown', KEY, TEXT, 12, '12', null],
    ['an emptied required key', KEY, TEXT, 'price', '', null],
    ['a new required key', KEY, TEXT, 'price', 'total', { value: 'total' }],
    ['a first tick', LINES, DECORATION, undefined, 'underline', { value: 'underline' }],
    ['the last tick cleared', LINES, DECORATION, 'underline', 'none', { value: undefined }],
    [
      'the same two lines in the other order',
      LINES,
      DECORATION,
      'line_through underline',
      'underline line_through',
      null,
    ],
  ];

  it.each(cases)('%s', (_, on, widget, value, next, expected) => {
    expect(fieldChange({ field: on, widget, value }, next)).toEqual(
      expected === null ? null : { keys: [on.key], ...(expected as object) },
    );
  });

  it('writes a tick the initial value does not stand for', () => {
    const on = { ...field('autoPageBreak', { kind: 'boolean' }), initial: true };
    expect(fieldChange({ field: on, widget: BOOLEAN, value: undefined }, false)).toEqual({
      keys: ['autoPageBreak'],
      value: false,
    });
    expect(fieldChange({ field: on, widget: BOOLEAN, value: false }, true)).toEqual({
      keys: ['autoPageBreak'],
      value: undefined,
    });
  });
});
