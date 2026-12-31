// `schemaGallery()` (in gallerySections.ts) over the real committed catalog: a
// section for each kind of field, and in it the states each kind is drawn in. The
// example key of a kind is whichever the catalog has first, so a key the engine
// adds may replace it; the values are the kind's own.

import { type CatalogField, surfaceFields } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { COMPOSITES } from '../panel/schema/composites';
import { editedField, shows, widgetFor } from '../panel/schema/widgets';
import { galleryCases, schemaGallery } from './gallerySections';

describe('schemaGallery', () => {
  it('returns one section per field kind, with the examples of each state', () => {
    const drawn = Object.fromEntries(
      schemaGallery().map(({ title, source, cases }) => [
        title,
        {
          surface: source.surface,
          // Whether there is an out-of-range example depends on the key, not the
          // kind; `galleryCases` has its own test for it.
          cases: cases
            .filter(({ state }) => state !== 'outOfRange')
            .map(({ state, values }) => {
              // The value is under the example's own key, and nothing else is set.
              const { [source.key]: value, ...rest } = values;
              return Object.keys(rest).length === 0 ? [state, value] : [state, values];
            }),
        },
      ]),
    );
    const style = { surface: 'style' };
    const onItem = { surface: expect.stringMatching(/^(style|item:)/) };
    const unset = ['unset', undefined];
    const sides = { top: '#000000', right: '#336699', bottom: '#000000', left: '#336699' };
    expect(drawn).toMatchObject({
      color: { ...style, cases: [unset, ['set', '#336699'], ['unshowable', 'blue']] },
      sides: { ...style, cases: [unset, ['set', '#336699'], ['unshowable', sides]] },
      length: {
        ...style,
        cases: [unset, ['set', '10mm'], ['unshowable', { pt: 10 }]],
      },
      text: {
        ...onItem,
        cases: [unset, ['set', 'Sample'], ['unshowable', ['Sample']]],
      },
      enum: { ...style, cases: [unset, ['set', 'italic'], ['unshowable', 42]] },
      number: {
        ...style,
        cases: [unset, ['set', 1.5], ['unshowable', { value: 1.5 }]],
      },
      percent: { ...style, cases: [unset, ['set', 0.5], ['unshowable', { value: 0.5 }]] },
      'composite: ImageFit': {
        surface: 'item:image',
        cases: [unset, ['set', 'stretch'], ['unshowable', 5]],
      },
      'composite: TextCombineUpright': { ...style, cases: [unset, ['set', 'all']] },
      'composite: TextDecoration': {
        ...style,
        cases: [unset, ['set', 'underline'], ['unshowable', 'overline']],
      },
      map: { ...onItem, cases: [unset, ['set', { name: { key: 'customer_name' } }]] },
      opaque: { ...onItem, cases: [unset, ['set', { href: 'https://example.com' }]] },
      boolean: { ...onItem, cases: [unset, ['set', false], ['unshowable', 'yes']] },
      ref: {
        ...style,
        cases: [unset, ['set', 'Noto Sans JP'], ['unshowable', ['Noto Sans JP']]],
      },
    });
  });

  it('gives every set value a control that shows it and every unshowable value one that cannot', () => {
    for (const section of schemaGallery()) {
      const widget = widgetFor(section.field.spec);
      const edited = editedField(section.field);
      for (const { state, values } of section.cases) {
        const value = values[section.field.key];
        if (widget === undefined || state === 'unset' || state === 'outOfRange') {
          continue;
        }
        const expected = state !== 'unshowable';
        expect([section.title, state, shows(widget, edited, value)]).toEqual([
          section.title,
          state,
          expected,
        ]);
      }
    }
  });

  it('takes each section field from the catalog surface its source names', () => {
    for (const section of schemaGallery()) {
      const surface =
        section.source.surface === 'style'
          ? ({ kind: 'style' } as const)
          : ({ kind: 'item', type: section.source.surface.slice('item:'.length) } as const);
      expect(surfaceFields(surface, COMPOSITES)).toContainEqual(section.field);
    }
  });
});

describe('galleryCases', () => {
  const field = (spec: CatalogField['spec']): CatalogField => ({
    key: 'k',
    spec,
    needs: [],
    condition: undefined,
    inert: [],
    below: [],
    required: false,
    initial: undefined,
  });

  it('draws only the unset row for a field with no sample', () => {
    expect(galleryCases(field({ kind: 'text' }), undefined)).toEqual([
      { state: 'unset', values: {} },
    ]);
  });

  it('adds an out-of-range row one below the lower bound, whatever the sample', () => {
    const outOfRange = (spec: CatalogField['spec'], sample?: { readonly set: unknown }) =>
      galleryCases(field(spec), sample)
        .filter((c) => c.state === 'outOfRange')
        .map((c) => c.values);
    expect(outOfRange({ kind: 'number', bounds: { minimum: 2 } }, { set: 5 })).toEqual([{ k: 1 }]);
    expect(outOfRange({ kind: 'length', bounds: { exclusiveMinimum: 0 }, units: [] })).toEqual([
      { k: -1 },
    ]);
    expect(outOfRange({ kind: 'number', bounds: { minimum: 10, exclusiveMinimum: 4 } })).toEqual([
      { k: 9 },
    ]);
    expect(outOfRange({ kind: 'number', bounds: { maximum: 9 } })).toEqual([]);
    expect(outOfRange({ kind: 'length', bounds: {}, units: [] })).toEqual([]);
    expect(outOfRange({ kind: 'text' })).toEqual([]);
  });

  it('leaves out the rows a sample has no value for', () => {
    expect(galleryCases(field({ kind: 'map', entry: [] }), { set: { a: 1 } })).toEqual([
      { state: 'unset', values: {} },
      { state: 'set', values: { k: { a: 1 } } },
    ]);
  });
});
