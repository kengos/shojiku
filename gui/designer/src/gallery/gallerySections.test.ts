// `schemaGallery()` (in gallerySections.ts) over the real committed catalog:
// the whole list of sections is compared with a literal, so a key the engine
// adds, reorders or drops makes this test fail before the gallery page shows a
// different example.

import { type CatalogField, surfaceFields } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { COMPOSITES } from '../panel/schema/composites';
import { editedField, shows, widgetFor } from '../panel/schema/widgets';
import { galleryCases, schemaGallery } from './gallerySections';

describe('schemaGallery', () => {
  it('returns one section per field kind, with the examples of each state', () => {
    expect(schemaGallery()).toEqual([
      {
        title: 'color',
        source: { surface: 'style', key: 'backgroundColor' },
        field: {
          key: 'backgroundColor',
          spec: { kind: 'color' },
          capability: 'style.backgroundColor',
          required: false,
          initial: undefined,
        },
        cases: [
          { state: 'unset', values: {} },
          { state: 'set', values: { backgroundColor: '#336699' } },
          { state: 'unshowable', values: { backgroundColor: 'blue' } },
        ],
      },
      {
        title: 'sides',
        source: { surface: 'style', key: 'borderColor' },
        field: {
          key: 'borderColor',
          spec: { kind: 'sides', scalar: { kind: 'color' } },
          capability: 'style.border',
          required: false,
          initial: '#000000',
        },
        cases: [
          { state: 'unset', values: {} },
          { state: 'set', values: { borderColor: '#336699' } },
          {
            state: 'unshowable',
            values: {
              borderColor: { top: '#000000', right: '#336699', bottom: '#000000', left: '#336699' },
            },
          },
        ],
      },
      {
        title: 'length',
        source: { surface: 'style', key: 'borderRadius' },
        field: {
          key: 'borderRadius',
          spec: { kind: 'length', bounds: { minimum: 0 } },
          capability: 'style.borderRadius',
          required: false,
          initial: undefined,
        },
        cases: [
          { state: 'unset', values: {} },
          { state: 'set', values: { borderRadius: '10mm' } },
          { state: 'unshowable', values: { borderRadius: { pt: 10 } } },
          { state: 'outOfRange', values: { borderRadius: -1 } },
        ],
      },
      {
        title: 'text',
        source: { surface: 'style', key: 'fontFamily' },
        field: {
          key: 'fontFamily',
          spec: { kind: 'text' },
          capability: undefined,
          required: false,
          initial: undefined,
        },
        cases: [
          { state: 'unset', values: {} },
          { state: 'set', values: { fontFamily: 'Noto Sans JP' } },
          { state: 'unshowable', values: { fontFamily: ['Noto Sans JP'] } },
        ],
      },
      {
        title: 'enum',
        source: { surface: 'style', key: 'fontStyle' },
        field: {
          key: 'fontStyle',
          spec: { kind: 'enum', choice: 'FontStyle', values: ['normal', 'italic'] },
          capability: 'style.fontStyle',
          required: false,
          initial: 'normal',
        },
        cases: [
          { state: 'unset', values: {} },
          { state: 'set', values: { fontStyle: 'italic' } },
          { state: 'unshowable', values: { fontStyle: 42 } },
        ],
      },
      {
        title: 'number',
        source: { surface: 'style', key: 'lineHeight' },
        field: {
          key: 'lineHeight',
          spec: { kind: 'number', bounds: { exclusiveMinimum: 0, maximum: 1000 } },
          capability: undefined,
          required: false,
          initial: 1.4,
        },
        cases: [
          { state: 'unset', values: {} },
          { state: 'set', values: { lineHeight: 1.5 } },
          { state: 'unshowable', values: { lineHeight: { value: 1.5 } } },
          { state: 'outOfRange', values: { lineHeight: -1 } },
        ],
      },
      {
        title: 'percent',
        source: { surface: 'style', key: 'opacity' },
        field: {
          key: 'opacity',
          spec: { kind: 'percent' },
          capability: 'style.opacity',
          required: false,
          initial: 1,
        },
        cases: [
          { state: 'unset', values: {} },
          { state: 'set', values: { opacity: 0.5 } },
          { state: 'unshowable', values: { opacity: { value: 0.5 } } },
        ],
      },
      {
        title: 'composite: TextCombineUpright',
        source: { surface: 'style', key: 'textCombineUpright' },
        field: {
          key: 'textCombineUpright',
          spec: { kind: 'composite', name: 'TextCombineUpright' },
          capability: 'style.textCombineUpright',
          required: false,
          initial: 'none',
        },
        cases: [
          { state: 'unset', values: {} },
          { state: 'set', values: { textCombineUpright: 'all' } },
        ],
      },
      {
        title: 'composite: TextDecoration',
        source: { surface: 'style', key: 'textDecoration' },
        field: {
          key: 'textDecoration',
          spec: { kind: 'composite', name: 'TextDecoration' },
          capability: 'style.textDecoration',
          required: false,
          initial: 'none',
        },
        cases: [
          { state: 'unset', values: {} },
          { state: 'set', values: { textDecoration: 'underline' } },
          { state: 'unshowable', values: { textDecoration: 'overline' } },
        ],
      },
      {
        title: 'map',
        source: { surface: 'item:text', key: 'bindings' },
        field: {
          key: 'bindings',
          spec: {
            kind: 'map',
            entry: [
              {
                key: 'format',
                spec: { kind: 'ref', ref: 'format' },
                capability: undefined,
                required: false,
                initial: undefined,
              },
              {
                key: 'key',
                spec: { kind: 'ref', ref: 'dataKey' },
                capability: undefined,
                required: true,
                initial: undefined,
              },
              {
                key: 'placeholder',
                spec: { kind: 'text' },
                capability: 'binding.placeholder',
                required: false,
                initial: undefined,
              },
              {
                key: 'scope',
                spec: { kind: 'enum', choice: 'BindingScope', values: ['element', 'document'] },
                capability: 'binding.scope',
                required: false,
                initial: 'element',
              },
            ],
          },
          capability: 'binding.declarations',
          required: false,
          initial: undefined,
        },
        cases: [
          { state: 'unset', values: {} },
          { state: 'set', values: { bindings: { name: { key: 'customer_name' } } } },
        ],
      },
      {
        title: 'opaque',
        source: { surface: 'item:text', key: 'link' },
        field: {
          key: 'link',
          spec: { kind: 'opaque' },
          capability: 'link.url',
          required: false,
          initial: undefined,
        },
        cases: [
          { state: 'unset', values: {} },
          { state: 'set', values: { link: { href: 'https://example.com' } } },
        ],
      },
      {
        title: 'boolean',
        source: { surface: 'item:table', key: 'autoPageBreak' },
        field: {
          key: 'autoPageBreak',
          spec: { kind: 'boolean' },
          capability: undefined,
          required: false,
          initial: true,
        },
        cases: [
          { state: 'unset', values: {} },
          { state: 'set', values: { autoPageBreak: false } },
          { state: 'unshowable', values: { autoPageBreak: 'yes' } },
        ],
      },
      {
        title: 'ref',
        source: { surface: 'item:ellipse', key: 'anchor' },
        field: {
          key: 'anchor',
          spec: { kind: 'ref', ref: 'item' },
          capability: 'ellipse.anchor',
          required: false,
          initial: undefined,
        },
        cases: [
          { state: 'unset', values: {} },
          { state: 'set', values: { anchor: 'title' } },
          { state: 'unshowable', values: { anchor: ['title'] } },
        ],
      },
    ]);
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
    capability: undefined,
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
    expect(outOfRange({ kind: 'length', bounds: { exclusiveMinimum: 0 } })).toEqual([{ k: -1 }]);
    expect(outOfRange({ kind: 'number', bounds: { minimum: 10, exclusiveMinimum: 4 } })).toEqual([
      { k: 9 },
    ]);
    expect(outOfRange({ kind: 'number', bounds: { maximum: 9 } })).toEqual([]);
    expect(outOfRange({ kind: 'length', bounds: {} })).toEqual([]);
    expect(outOfRange({ kind: 'text' })).toEqual([]);
  });

  it('leaves out the rows a sample has no value for', () => {
    expect(galleryCases(field({ kind: 'map', entry: [] }), { set: { a: 1 } })).toEqual([
      { state: 'unset', values: {} },
      { state: 'set', values: { k: { a: 1 } } },
    ]);
  });
});
