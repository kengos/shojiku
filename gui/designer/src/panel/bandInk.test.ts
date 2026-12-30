// What the pictures of a table draw one band with.

import { Editor } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { cascadeAt } from '../testkit/cascade';
import { bandFill, bandInk } from './bandInk';

const TABLE = 'sections.body.items[0]';
const FLOOR = { textAlign: 'left', color: '#000000', fontWeight: 'normal' };

function docWith(table: unknown, rest: Record<string, unknown> = {}): Record<string, unknown> {
  return { sections: { body: { items: [table] } }, ...rest };
}

function band(
  doc: Record<string, unknown>,
  part: 'header' | 'row',
  floor: Record<string, unknown> = FLOOR,
) {
  const editor = Editor.create(JSON.stringify(doc));
  return cascadeAt((path) => editor.read(path), TABLE, { floor }, part);
}

describe('bandInk — what the miniature draws', () => {
  it('reports the EFFECTIVE ink, not the authored one', () => {
    const doc = docWith({ type: 'table' }, { defaults: { style: { color: '#00aa00' } } });
    expect(bandInk(band(doc, 'header'))).toEqual({ color: '#00aa00', bold: false, fill: '' });
  });

  it('reads a bold band, however the boldness arrives', () => {
    const doc = docWith(
      {
        type: 'table',
        header: { style: { fontWeight: 'bold' } },
        row: { styleNames: ['strong'] },
      },
      { styles: { strong: { fontWeight: 'bold' } } },
    );
    expect(bandInk(band(doc, 'header')).bold).toBe(true);
    expect(bandInk(band(doc, 'row')).bold).toBe(true);
  });
});

// `table_header_atom` resolves the header's own style AND its `styleNames`, and
// falls back to `#ededed` only when THAT produced nothing. Reading the wire alone
// would report the floor for a header tinted through a named style.
describe('bandFill — resolved, then floored', () => {
  const FLOOR = '#ededed';

  function headerFill(doc: Record<string, unknown>) {
    return bandFill(band(doc, 'header', {}));
  }

  it('falls to the engine floor when nothing supplies a fill', () => {
    expect(headerFill(docWith({ type: 'table' }))).toEqual({
      value: FLOOR,
      cascade: FLOOR,
      own: '',
      origin: 'engine',
      styleName: '',
      cascadeOrigin: 'engine',
      cascadeStyleName: '',
    });
  });

  it("reports an authored fill as the band's OWN value", () => {
    expect(
      headerFill(docWith({ type: 'table', header: { style: { backgroundColor: '#dbe7ff' } } })),
    ).toMatchObject({ value: '#dbe7ff', own: '#dbe7ff', origin: 'own' });
  });

  it('says what an authored fill gives way to: the named style, else the floor', () => {
    const header = { style: { backgroundColor: '#dbe7ff' } };
    const own = { value: '#dbe7ff', own: '#dbe7ff', origin: 'own', styleName: '' };
    expect(headerFill(docWith({ type: 'table', header }))).toEqual({
      ...own,
      cascade: FLOOR,
      cascadeOrigin: 'engine',
      cascadeStyleName: '',
    });
    expect(
      headerFill(
        docWith(
          { type: 'table', header: { ...header, styleNames: ['dark'] } },
          { styles: { dark: { backgroundColor: '#1f2937' } } },
        ),
      ),
    ).toEqual({
      ...own,
      cascade: '#1f2937',
      cascadeOrigin: 'style',
      cascadeStyleName: 'dark',
    });
  });

  it('reports a fill arriving through `styleNames`, rather than the floor', () => {
    const doc = docWith(
      { type: 'table', header: { styleNames: ['dark'] } },
      { styles: { dark: { backgroundColor: '#1f2937' } } },
    );
    expect(headerFill(doc)).toMatchObject({
      value: '#1f2937',
      origin: 'style',
      styleName: 'dark',
    });
  });

  it('has no floor on the body row', () => {
    expect(bandFill(band(docWith({ type: 'table' }), 'row', {}))).toMatchObject({
      value: '',
      origin: 'unset',
    });
  });

  it('carries a named-style fill into the miniature too', () => {
    const doc = docWith(
      { type: 'table', row: { styleNames: ['tint'] } },
      { styles: { tint: { backgroundColor: '#eef2ff' } } },
    );
    expect(bandInk(band(doc, 'row', {})).fill).toBe('#eef2ff');
  });
});
