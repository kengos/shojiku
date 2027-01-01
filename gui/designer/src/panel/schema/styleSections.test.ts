// The section table against the style keys the catalog is known to have, and how
// a list of fields is laid out by it.

import { surfaceKeys } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG as CATALOG } from '../../i18n/catalog';
import { known, STYLE_KEY_NAMES } from '../../testkit/styleKeyNames';
import { STYLE_SECTIONS, sectionsFor, sectionsOf, usualFirst } from './styleSections';

const field = (key: string) => ({ key });

describe('the section table', () => {
  const placed = STYLE_SECTIONS.flatMap((section) => section.keys);

  it('has each known style key in exactly one section', () => {
    expect([...placed].sort()).toEqual([...STYLE_KEY_NAMES].sort());
    const listed = known(surfaceKeys({ kind: 'defaultsStyle' }));
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.filter((key) => !placed.includes(key))).toEqual([]);
  });

  it('titles the sections in this order', () => {
    const { chrome } = CATALOG.en;
    expect(STYLE_SECTIONS.map(({ id, titleKey }) => [id, chrome[titleKey]])).toEqual([
      ['text', 'Text'],
      ['typesetting', 'Vertical text & line breaks'],
      ['overflow', 'Overflow'],
      ['fill', 'Fill and border'],
      ['opacity', 'Opacity'],
    ]);
  });
});

describe('sectionsOf', () => {
  it('puts each field in its section, a key in none in the rest, and drops an empty section', () => {
    const [textGlow, overflow, color] = ['textGlow', 'overflow', 'color'].map(field);
    expect(sectionsOf([textGlow, overflow, color])).toEqual({
      sections: [
        { id: 'text', titleKey: 'panel.itemSection.text.title', fields: [color] },
        { id: 'overflow', titleKey: 'panel.itemSection.overflow.title', fields: [overflow] },
      ],
      rest: [textGlow],
    });
  });

  it('orders a section by the table and the rest as they came', () => {
    const { sections, rest } = sectionsOf(
      ['zeta', 'verticalAlign', 'alpha', 'fontSize', 'letterSpacing'].map(field),
    );
    expect(sections.map(({ fields }) => fields.map(({ key }) => key))).toEqual([
      ['fontSize', 'letterSpacing', 'verticalAlign'],
    ]);
    expect(rest.map(({ key }) => key)).toEqual(['zeta', 'alpha']);
    expect(sectionsOf([])).toEqual({ sections: [], rest: [] });
  });
});

describe('usualFirst', () => {
  const keys = (fields: readonly { readonly key: string }[]) => fields.map(({ key }) => key);

  it('takes the usual ones out in the order of the table, and leaves the others as they came', () => {
    const { usual, others } = usualFirst(
      ['zeta', 'backgroundColor', 'opacity', 'color', 'letterSpacing', 'fontSize'].map(field),
      { kind: 'frameStyle' },
    );
    expect(keys(usual)).toEqual(['fontSize', 'color', 'backgroundColor']);
    expect(keys(others)).toEqual(['zeta', 'opacity', 'letterSpacing']);
  });

  it('leaves the vertical alignment of a named style to the others', () => {
    const fields = ['verticalAlign', 'fontSize'].map(field);
    expect(keys(usualFirst(fields, { kind: 'style' }).others)).toEqual(['verticalAlign']);
    expect(keys(usualFirst(fields, { kind: 'frameStyle' }).others)).toEqual([]);
  });

  it('knows as usual only keys of the section that names them, in its order', () => {
    for (const { keys: all, usual } of STYLE_SECTIONS) {
      expect(all.filter((key) => usual.includes(key))).toEqual(usual);
    }
  });
});

describe('sectionsFor', () => {
  it('names the fill of manuscript paper alone, whose ruling is edited elsewhere', () => {
    const paper = sectionsFor({ kind: 'itemStyle', type: 'char_grid' });
    expect(paper.map(({ id }) => id)).toEqual(STYLE_SECTIONS.map(({ id }) => id));
    expect(paper.filter((section, at) => section !== STYLE_SECTIONS[at])).toEqual([
      expect.objectContaining({ id: 'fill', titleKey: 'panel.itemSection.fill.fillOnly' }),
    ]);
    expect(sectionsFor({ kind: 'itemStyle', type: 'text' })).toBe(STYLE_SECTIONS);
  });

  it('names the text of a table as that of all of it, and its fill section by the border', () => {
    const table = sectionsFor({ kind: 'itemStyle', type: 'table' });
    expect(table.map(({ id }) => id)).toEqual(STYLE_SECTIONS.map(({ id }) => id));
    expect(table.filter((section, at) => section !== STYLE_SECTIONS[at])).toEqual([
      expect.objectContaining({ id: 'text', titleKey: 'panel.tableSection.text.title' }),
      expect.objectContaining({ id: 'fill', titleKey: 'panel.tableSection.border.title' }),
    ]);
  });
});
