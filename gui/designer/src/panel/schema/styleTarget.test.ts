// Which surface of the key catalog each place of a document that writes a
// `style:` is, and the keys it is written at.

import { Editor, type ReadFn } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { styleTarget } from './styleTarget';

const SPAN = { text: 'a' };
const T = 'sections.body.items[0]';

function readOf(...items: readonly unknown[]): ReadFn {
  const editor = Editor.create(JSON.stringify({ sections: { body: { type: 'flow', items } } }));
  return (path) => editor.read(path);
}

const STYLE = { base: ['style'], names: ['styleNames'] };
const table = { type: 'table', row: { conditionalStyles: [{}, 7] }, headerGroups: [{}, 'x'] };

describe('styleTarget', () => {
  it.each([
    ['a text', { type: 'text', text: 'a' }, { kind: 'itemStyle', type: 'text', spans: false }],
    [
      'a text with a span',
      { type: 'text', spans: [SPAN] },
      { kind: 'itemStyle', type: 'text', spans: true },
    ],
    [
      'a text whose spans are empty',
      { type: 'text', spans: [] },
      { kind: 'itemStyle', type: 'text', spans: false },
    ],
    ['a table', table, { kind: 'itemStyle', type: 'table', spans: false }],
    ['a node with no type', { text: 'a' }, { kind: 'itemStyle', type: '', spans: false }],
  ])('is the item’s own style on %s', (_, item, surface) => {
    expect(styleTarget(readOf(item), T)).toEqual({ path: T, ...STYLE, surface });
  });

  it('is a style with no named styles on a line', () => {
    expect(styleTarget(readOf({ type: 'line' }), T)).toEqual({
      path: T,
      base: ['style'],
      names: null,
      surface: { kind: 'lineStyle' },
    });
  });

  it.each([
    ['a text column', {}, 'text'],
    ['a column of QR codes', { type: 'qr_code' }, 'qr_code'],
    ['a column of images', { type: 'image' }, 'image'],
    ['a column with a cell, whatever its type', { type: 'image', cell: {} }, 'cell'],
    ['a column that is no map', 7, 'text'],
  ])('is a column’s by what it holds: %s', (_, column, content) => {
    const read = readOf({ type: 'table', columns: [column] });
    expect(styleTarget(read, `${T}.columns[0]`)).toEqual({
      path: `${T}.columns[0]`,
      ...STYLE,
      surface: { kind: 'columnStyle', content },
    });
  });

  it.each([
    [`${T}.row.conditionalStyles[0]`, 'rule'],
    [`${T}.row.conditionalStyles[1]`, 'rule'],
    [`${T}.headerGroups[0]`, 'group'],
    [`${T}.headerGroups[1]`, 'group'],
  ])('is a table part’s at %s, a hostile entry included', (path, place) => {
    expect(styleTarget(readOf(table), path)).toEqual({
      path,
      ...STYLE,
      surface: { kind: 'tableStyle', place },
    });
  });

  it.each([
    ['a repeat’s cell', { type: 'repeat', cell: {} }, `${T}.cell`],
    ['a card’s item', { type: 'repeat_flow', item: {} }, `${T}.item`],
    ['a column’s cell', { type: 'table', columns: [{ cell: {} }] }, `${T}.columns[0].cell`],
  ])('is a frame’s on %s', (_, item, path) => {
    expect(styleTarget(readOf(item), path)).toEqual({
      path,
      ...STYLE,
      surface: { kind: 'frameStyle' },
    });
  });

  it.each([
    [
      'header',
      ['header', 'style'],
      ['header', 'styleNames'],
      { kind: 'tableStyle', place: 'header' },
    ],
    ['row', ['row', 'style'], ['row', 'styleNames'], { kind: 'tableStyle', place: 'row' }],
    [
      'alternateRow',
      ['row', 'alternateStyle'],
      ['row', 'alternateStyleNames'],
      { kind: 'tableStyle', place: 'alternateRow' },
    ],
    ['mark', ['mark', 'style'], ['mark', 'styleNames'], { kind: 'markStyle' }],
  ] as const)('is the %s a node holds, before it has one too', (part, base, names, surface) => {
    expect(styleTarget(readOf({ type: 'x' }), T, part)).toEqual({ path: T, base, names, surface });
  });

  it('is nothing where there is no node to read', () => {
    const read = readOf({ type: 'text' });
    const throwing: ReadFn = () => {
      throw new Error('alias bomb');
    };
    expect(styleTarget(read, `${T}.nope`)).toBeNull();
    expect(styleTarget(read, `${T}.type`)).toBeNull();
    expect(styleTarget(read, 'not a path [')).toBeNull();
    expect(styleTarget(read, 'sections.body.items[9]', 'header')).toBeNull();
    expect(styleTarget(throwing, T)).toBeNull();
  });
});
