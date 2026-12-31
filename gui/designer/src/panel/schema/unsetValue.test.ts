// What one field shows while its key is unset, by surface: nothing on a named
// style, the catalog's initial value, or the value an item renders with, read
// into the display its control draws.

import type { CatalogField } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { EMPTY_CASCADE } from '../../testkit/cascade';
import type { CascadeContext } from '../../toolbar/cascade';
import { effectiveValueIn } from '../../toolbar/effective';
import { COMPOSITES } from './composites';
import { MEASURE, PERCENT } from './numericControls';
import { DATA_KEY, FORMAT } from './pickerControls';
import { BOOLEAN, COLOR, ENUM, TEXT } from './scalarControls';
import { type UnsetValue, unsetValue } from './unsetValue';
import type { ItemValues, Widget } from './widgetTypes';

function field(key: string, spec: CatalogField['spec'], initial?: unknown): CatalogField {
  return {
    key,
    spec,
    needs: [],
    condition: undefined,
    inert: [],
    below: [],
    required: false,
    initial,
  };
}

const OPACITY = field('opacity', { kind: 'percent' }, 1);
const WEIGHT = field('fontWeight', { kind: 'enum', values: ['normal', 'bold'] }, 'normal');
const LINES = field('textDecoration', { kind: 'composite', name: 'TextDecoration' }, 'none');
const COMBINE = field('textCombineUpright', { kind: 'composite', name: 'TextCombineUpright' });
const BREAK = field('autoPageBreak', { kind: 'boolean' }, true);
const COLOUR = field('color', { kind: 'color' }, '#000000');
const RADIUS = field('borderRadius', { kind: 'length', bounds: {}, units: ['pt'] });
const SIZE = field('fontSize', { kind: 'length', bounds: {}, units: ['pt'] }, 10);
const WIDTH = field('borderWidth', { kind: 'number', bounds: {} }, 0);
const DECORATION = COMPOSITES.get('TextDecoration') as Widget;
const COMBINED = COMPOSITES.get('TextCombineUpright') as Widget;

const FROM_ENGINE = { placeholder: undefined, source: null, unread: undefined };

describe('on a surface without an item', () => {
  it('is the initial value as the control draws it', () => {
    const cases: readonly [CatalogField, Widget, UnsetValue][] = [
      [OPACITY, PERCENT, { ...FROM_ENGINE, shown: '100', placeholder: '100' }],
      [SIZE, MEASURE, { ...FROM_ENGINE, shown: '10', placeholder: '10' }],
      [WEIGHT, ENUM, { ...FROM_ENGINE, shown: 'normal' }],
      [LINES, DECORATION, { ...FROM_ENGINE, shown: 'none' }],
      [BREAK, BOOLEAN, { ...FROM_ENGINE, shown: true }],
      [COLOUR, COLOR, { ...FROM_ENGINE, shown: '#000000' }],
      [RADIUS, MEASURE, { ...FROM_ENGINE, shown: undefined }],
      [{ ...BREAK, initial: false }, BOOLEAN, { ...FROM_ENGINE, shown: false }],
      [{ ...BREAK, initial: undefined }, BOOLEAN, { ...FROM_ENGINE, shown: false }],
      [{ ...LINES, initial: undefined }, DECORATION, { ...FROM_ENGINE, shown: 'none' }],
      // An object is no text, and a picker draws no placeholder.
      [field('text', { kind: 'text' }, { a: 1 }), TEXT, { ...FROM_ENGINE, shown: undefined }],
      [field('key', { kind: 'text' }, 'price'), DATA_KEY, { ...FROM_ENGINE, shown: 'price' }],
      [field('format', { kind: 'text' }, 'yen'), FORMAT, { ...FROM_ENGINE, shown: 'yen' }],
    ];
    for (const [on, widget, expected] of cases) {
      expect([on.key, unsetValue(on, widget, 'initial')]).toEqual([on.key, expected]);
    }
  });

  it('is nothing on a named style, but for the state of a checkbox', () => {
    const shown = (on: CatalogField, widget: Widget) => unsetValue(on, widget, 'blank');
    expect(shown(OPACITY, PERCENT)).toEqual({ ...FROM_ENGINE, shown: undefined });
    expect(shown(WEIGHT, ENUM)).toEqual({ ...FROM_ENGINE, shown: undefined });
    expect(shown(BREAK, BOOLEAN)).toEqual({ ...FROM_ENGINE, shown: true });
    expect(shown(LINES, DECORATION)).toEqual({ ...FROM_ENGINE, shown: 'none' });
  });
});

describe('on an item', () => {
  /** An item in the named style `s`, which holds `style`. */
  function styled(style: Record<string, unknown>): ItemValues {
    const context: CascadeContext = {
      ...EMPTY_CASCADE,
      own: { style: undefined, styleNames: ['s'] },
      registry: { s: style },
    };
    return { effective: (key) => effectiveValueIn(context, key) };
  }
  const source = { kind: 'style', name: 's' } as const;

  it('is the value it renders with, in the form the control draws', () => {
    const cases: readonly [CatalogField, Widget, unknown, string | boolean][] = [
      [WEIGHT, ENUM, 'bold', 'bold'],
      [OPACITY, PERCENT, 0.5, '50'],
      [LINES, DECORATION, 'underline line_through', 'underline line_through'],
      [LINES, DECORATION, 'line_through underline', 'underline line_through'],
      [COMBINE, COMBINED, { digits: 2 }, 'digits2'],
      [COLOUR, COLOR, '#b91c1c', '#b91c1c'],
      [SIZE, MEASURE, '2em', '2em'],
    ];
    for (const [on, widget, value, shown] of cases) {
      expect(unsetValue(on, widget, styled({ [on.key]: value }))).toEqual({
        shown,
        placeholder: widget === PERCENT || widget === MEASURE ? shown : undefined,
        source,
        unread: undefined,
      });
    }
  });

  it('reads the text of an on/off value back into the state of its box', () => {
    const value = (text: string): ItemValues => ({
      effective: () => ({
        value: text,
        cascade: text,
        own: '',
        origin: 'style',
        styleName: 's',
        cascadeOrigin: 'style',
        cascadeStyleName: 's',
      }),
    });
    const at = (text: string) => unsetValue(BREAK, BOOLEAN, value(text));
    expect(at('false')).toEqual({ ...FROM_ENGINE, shown: false, source });
    expect(at('true')).toEqual({ ...FROM_ENGINE, shown: true, source });
    expect(at('yes')).toEqual({ ...FROM_ENGINE, shown: false, source, unread: 'yes' });
    // Only an on/off key reads the word as a state.
    expect(unsetValue(WEIGHT, ENUM, value('true'))).toEqual({
      ...FROM_ENGINE,
      shown: 'true',
      source,
    });
  });

  it('keeps a value the control cannot draw as it is written', () => {
    expect(unsetValue(COLOUR, COLOR, styled({ color: 'blue' }))).toEqual({
      shown: undefined,
      placeholder: undefined,
      source,
      unread: 'blue',
    });
    // The boxes still draw a state: the one without a line.
    expect(unsetValue(LINES, DECORATION, styled({ textDecoration: 'overline' }))).toEqual({
      shown: 'none',
      placeholder: undefined,
      source,
      unread: 'overline',
    });
  });

  it('is a value by side, not the initial one, where a style has one for each side', () => {
    expect(unsetValue(WIDTH, MEASURE, styled({ borderWidth: { top: 3 } }))).toEqual({
      shown: undefined,
      placeholder: undefined,
      source,
      unread: undefined,
      bySide: true,
    });
    expect(unsetValue(WIDTH, MEASURE, styled({ borderWidth: 3 })).bySide).toBeUndefined();
  });

  it('is the initial value, with no source, where nothing in the document sets the key', () => {
    expect(unsetValue(OPACITY, PERCENT, styled({}))).toEqual({
      ...FROM_ENGINE,
      shown: '100',
      placeholder: '100',
    });
    expect(unsetValue(RADIUS, MEASURE, styled({}))).toEqual({ ...FROM_ENGINE, shown: undefined });
  });
});
