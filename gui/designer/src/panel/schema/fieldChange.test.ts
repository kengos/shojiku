// What one field writes for the display it is left in: an edit of its key, a
// removal, or nothing when the display does not move the value, and what the
// field shows once its key is removed.

import type { CatalogField } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { COMPOSITES } from './composites';
import { fieldChange, unsetDisplay } from './fieldChange';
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
const BREAK = field('autoPageBreak', { kind: 'boolean' });
const DECORATION = COMPOSITES.get('TextDecoration') as Widget;

/** What is done, the field and its widget, the value now, the display the field
 * is left in, the display without the key, and the edit. */
type Case = readonly [
  string,
  CatalogField,
  Widget,
  unknown,
  Shown,
  Shown | undefined,
  { readonly value: unknown } | null,
];

describe('fieldChange', () => {
  const cases: readonly Case[] = [
    // A checkbox removes the key where that leaves the same display.
    ['ticks a line', LINES, DECORATION, undefined, 'underline', 'none', { value: 'underline' }],
    ['unticks it', LINES, DECORATION, 'underline', 'none', 'none', { value: undefined }],
    [
      'unticks a line of the style',
      LINES,
      DECORATION,
      undefined,
      'none',
      'underline',
      { value: 'none' },
    ],
    ['ticks it again', LINES, DECORATION, 'none', 'underline', 'underline', { value: undefined }],
    // A select, a number and a text write what was picked or typed.
    ['picks the weight of the style', WEIGHT, ENUM, undefined, 'bold', 'bold', { value: 'bold' }],
    ['types the length of the style', SPACING, MEASURE, undefined, '12', '12', { value: 12 }],
    ['types text that is no length', SPACING, MEASURE, 12, 'abc', undefined, null],
    ['empties a required key', KEY, TEXT, 'price', '', undefined, null],

    ['types another length', SPACING, MEASURE, 12, '13', undefined, { value: 13 }],
    ['empties a length', SPACING, MEASURE, 12, '', undefined, { value: undefined }],
    ['empties a length over none', SPACING, MEASURE, undefined, '', undefined, null],
    ['types a length past the bound', SPACING, MEASURE, 12, '5000', undefined, null],
    ['types the same length', SPACING, MEASURE, 12, '12', undefined, null],
    ['leaves a percentage shown rounded', OPACITY, PERCENT, 0.12345, '12.3', '100', null],
    ['picks the option already set', WEIGHT, ENUM, 'bold', 'bold', 'normal', null],
    ['picks the unset row', WEIGHT, ENUM, 'bold', '', 'normal', { value: undefined }],
    ['types a number as it is shown', KEY, TEXT, 12, '12', undefined, null],
    ['types another required key', KEY, TEXT, 'price', 'total', undefined, { value: 'total' }],
    [
      'leaves two lines written in the other order',
      LINES,
      DECORATION,
      'line_through underline',
      'underline line_through',
      'none',
      null,
    ],
    ['ticks a box', BREAK, BOOLEAN, false, true, true, { value: undefined }],
    ['unticks a box', BREAK, BOOLEAN, undefined, false, true, { value: false }],
    [
      'unticks a box of a required key',
      field('autoPageBreak', { kind: 'boolean' }, true),
      BOOLEAN,
      true,
      false,
      false,
      { value: false },
    ],
  ];

  it.each(cases)('%s', (_, on, widget, value, next, base, expected) => {
    expect(fieldChange({ field: on, widget, value }, next, base)).toEqual(
      expected === null ? null : { keys: [on.key], ...expected },
    );
  });
});

describe('unsetDisplay', () => {
  it('is the initial value as the control draws it', () => {
    const initial = (on: CatalogField, value: unknown) => ({ ...on, initial: value });
    expect(unsetDisplay(initial(OPACITY, 1), PERCENT)).toBe('100');
    expect(unsetDisplay(initial(WEIGHT, 'normal'), ENUM)).toBe('normal');
    expect(unsetDisplay(initial(LINES, 'underline'), DECORATION)).toBe('underline');
    expect(unsetDisplay(initial(BREAK, true), BOOLEAN)).toBe(true);
  });

  it('is an empty box where there is no initial value, and nothing for another control', () => {
    expect(unsetDisplay(LINES, DECORATION)).toBe('none');
    expect(unsetDisplay(BREAK, BOOLEAN)).toBe(false);
    expect(unsetDisplay(WEIGHT, ENUM)).toBeUndefined();
  });
});
