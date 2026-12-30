// The unset values and the ranges the panel reads from the engine's key catalog
// for keys outside `Style`. Each case starts one key at another value, or ends a
// range elsewhere, as an engine release would, and expects the panel to follow:
// what a field states while unset, where its buttons step from, which pick
// writes nothing, and which entry is cut or refused.

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { BorderPen } from './BorderPen';
import { bandRepeatOp, effectiveRepeat } from './bandModel';
import { readBorder } from './borderModel';
import { presetOps } from './borderOps';
import type { Pen } from './borderTypes';
import { carriedCellFrame } from './carriedCellFrame';
import { readCharGrid, writingModeOp } from './charGrid';
import { kinsokuOp, readCharGridInk, rulingWidthOp } from './charGridInk';
import { capped } from './engineBounds';
import { containerLayoutFor } from './layoutModel';
import { lineStyleOps, readLineStyle } from './lineModel';
import { readMarginView } from './marginModel';
import { PropertyPanel } from './PropertyPanel';
import { readPageView } from './pageSetupModel';
import { orientationOp } from './pageSetupOps';
import { cutMarksOp, fillOrderOp, gridCountOp, newPageOp, readRepeatGrid } from './repeatGrid';
import { strokeWidthOp } from './shapeStyle';
import { rowsSummary } from './tableContentSummaries';
import { readTableSettings } from './tableSettingsModel';
import { emptyBehaviorOp, flagToggleOp, rowModeOps } from './tableSettingsOps';
import { letterSpacingOp } from './textLookOps';

/** What an engine release changes, by catalog place (`RowSpec.minHeight`); both
 * empty = the catalog as it is. */
const release = vi.hoisted(() => ({
  initial: {} as Record<string, unknown>,
  bounds: {} as Record<string, { minimum?: number; maximum?: number }>,
  style: {} as Record<string, unknown>,
}));

vi.mock('@shojiku/designer-core', async (original) => {
  const core = await original<typeof import('@shojiku/designer-core')>();
  return {
    ...core,
    keyInitial: (shape: string, key: string) =>
      release.initial[`${shape}.${key}`] ?? core.keyInitial(shape, key),
    keyBounds: (shape: string, key: string) =>
      release.bounds[`${shape}.${key}`] ?? core.keyBounds(shape, key),
    itemStyleInitial: (type: string, key: string) =>
      release.style[key] ?? core.itemStyleInitial(type, key),
  };
});

afterEach(() => {
  release.initial = {};
  release.bounds = {};
  release.style = {};
});

const P = 'sections.body.items[0]';
/** A `read` that finds `node` at the first item and nothing else. */
const at = (node: unknown) => (path: string) => (path === P ? node : undefined);
const remove = (...keys: string[]) => ({ op: 'removeKey', path: P, keys });
const set = (value: unknown, ...keys: string[]) => ({ op: 'setScalar', path: P, keys, value });

function Panel({ item, path }: { readonly item: string; readonly path: string }) {
  const list = item === '' ? ' []' : `\n      - ${item}`;
  const editor = useEditor(`sections:\n  body:\n    type: flow\n    items:${list}\n`);
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path={path} />
      <output>{editor.text}</output>
    </I18nProvider>
  );
}

/** One panel field, with its tab open and every section in it unfolded. */
function field(item: string, tab: string, label: string, path = P): HTMLInputElement {
  const { container } = render(<Panel item={item} path={path} />);
  if (tab !== '') {
    fireEvent.click(screen.getByRole('tab', { name: tab }));
  }
  for (const toggle of container.querySelectorAll('h3 button[aria-expanded="false"]')) {
    fireEvent.click(toggle);
  }
  return screen.getByLabelText(label, { selector: 'input' }) as HTMLInputElement;
}
const up = (label: string) =>
  fireEvent.click(screen.getByRole('button', { name: `Increase ${label}` }));
const text = () => screen.getByRole('status').textContent;

const TABLE = '{ type: table, data: { key: rows }, columns: [{ label: A }] }';
const REPEAT = '{ type: repeat, data: { key: rows }, grid: {}, items: [] }';
const CARDS = '{ type: repeat_flow, data: { key: rows }, items: [] }';
const ROW = '{ type: container, box: { direction: row }, items: [] }';
const GRID =
  '{ type: container, box: { type: grid, columns: 9 }, items: [{ type: text, text: a }] }';
const TEXT = '{ type: text, text: a }';
const PAPER = '{ type: char_grid, text: a, grid: { charsPerLine: 5, lines: 2 } }';
const LINE = '{ type: line, from: { x: 0, y: 0 }, to: { item: a, edge: left } }';

describe('a field left empty, at another engine value', () => {
  it.each([
    ['Item.table.cellPadding', 'Cell padding', '', TABLE, 'cellPadding: 8'],
    ['RowSpec.minHeight', 'Minimum height', '', TABLE, 'minHeight: 8'],
    ['GridSpec.columns', 'Columns', 'Layout', REPEAT, 'columns: 8'],
    ['GridSpec.rows', 'Rows', 'Layout', REPEAT, 'rows: 8'],
    ['Item.repeat_flow.gap', 'Space between cards', '', CARDS, 'gap: 8'],
    ['OptBox.gap', 'Spacing', 'Layout', ROW, 'gap: 8'],
    ['OptBox.gap', 'Column spacing', 'Layout', GRID, 'columnGap: 8'],
    ['OptBox.padding', 'Padding (all sides)', 'Layout', TEXT, 'padding: 8'],
    ['OptBox.margin', 'Margin: Top', 'Layout', TEXT, 'margin: { top: 8 }'],
    ['AnchorOffset.x', 'End offset X', 'Layout', LINE, 'offset: { x: 8 }'],
    ['AnchorOffset.y', 'End offset Y', 'Layout', LINE, 'offset: { y: 8 }'],
  ])('states %s and steps from it (%s)', (key, label, tab, item, written) => {
    release.initial = { [key]: 7 };
    expect(field(item, tab, label).placeholder).toBe('7');
    up(label);
    expect(text()).toContain(written);
  });

  it('removes the offset of a line end at the engine value, and writes a 0', () => {
    release.initial = { 'AnchorOffset.x': 7 };
    const shifted = LINE.replace('edge: left', 'edge: left, offset: { x: 3 }');
    field(shifted, 'Layout', 'End offset X');
    const type = (value: string) =>
      fireEvent.blur(screen.getByLabelText('End offset X', { selector: 'input' }), {
        target: { value },
      });
    type('0');
    expect(text()).toContain('offset: { x: 0 }');
    type('7');
    expect(text()).not.toContain('offset');
  });

  it('states and steps the space between body items', () => {
    release.initial = { 'Body.flow.gap': 7 };
    expect(field('', '', 'Space between items', 'sections.body').placeholder).toBe('7');
    up('Space between items');
    expect(text()).toContain('gap: 8');
  });

  it.each([
    ['OptBox.columnSpan', 'Cells across', 'columnSpan: 8'],
    ['OptBox.rowSpan', 'Cells down', 'rowSpan: 8'],
  ])('states and steps %s', (key, label, written) => {
    release.initial = { [key]: 7 };
    const input = field(GRID, 'Layout', label, `${P}.items[0]`);
    expect(input.placeholder).toBe('7');
    up(label);
    expect(text()).toContain(written);
    // Typing the engine's own value removes the key again.
    fireEvent.blur(screen.getByLabelText(label, { selector: 'input' }), { target: { value: '7' } });
    expect(text()).not.toContain('Span');
  });

  // Each key reads the side of its own shape: a padding has no `auto` side.
  it.each([
    ['padding', 'Padding: Top', '7', 'top: 8'],
    ['margin', 'Margin: Top', '9', 'top: 10'],
  ])('states a side of a %s beside other sides on its own', (key, label, stated, written) => {
    release.initial = {
      'InsetSpec.top': 7,
      'EdgeMapRepr.top': 9,
      'OptBox.padding': 5,
      'OptBox.margin': 5,
    };
    const item = `{ type: text, text: a, box: { ${key}: { left: 3 } } }`;
    expect(field(item, 'Layout', label).placeholder).toBe(stated);
    up(label);
    expect(text()).toContain(written);
  });

  it.each([
    ['GridSpec.gap', REPEAT, 'Layout', 'Column gap'],
    ['OptBox.margin', TEXT, 'Layout', 'Margin: Left'],
    ['CharGridSpec.lineGap', PAPER, 'Layout', 'Line gap'],
    ['CharGridSpec.charGap', PAPER, 'Layout', 'Cell gap'],
    ['Item.page_number.format', '{ type: page_number }', '', 'Pattern'],
    ['TextMark.padding', '{ type: text, text: a, mark: {} }', '', 'Space between text and circle'],
  ])('states %s', (key, item, tab, label) => {
    release.initial = { [key]: '7pt' };
    expect(field(item, tab, label).placeholder).toBe('7pt');
  });

  it('names the circle’s own space in the list of choices too', () => {
    release.initial = { 'TextMark.padding': '7pt' };
    field('{ type: text, text: a, mark: {} }', '', 'Space between text and circle');
    fireEvent.click(
      screen.getByRole('button', { name: /Space between text and circle/, expanded: false }),
    );
    expect(screen.getAllByRole('menuitem')[0].textContent).toContain('7pt');
  });

  it('states a text’s letter spacing and steps from it', () => {
    release.style = { letterSpacing: 7 };
    expect(field(TEXT, 'Style', 'Letter spacing').placeholder).toBe('7');
    up('Letter spacing');
    expect(text()).toContain('letterSpacing: 7.5');
  });

  it('states a text’s opacity in percent and steps from it', () => {
    release.style = { opacity: 0.5 };
    expect(field(TEXT, 'Style', 'Opacity').placeholder).toBe('50');
    up('Opacity');
    expect(text()).toContain('opacity: 0.6');
  });

  it('states a line’s opacity from the line’s own shape', () => {
    release.initial = { 'LineStyle.opacity': 0.3 };
    release.style = { opacity: 0.5 };
    expect(field(LINE, 'Style', 'Opacity').placeholder).toBe('30');
    up('Opacity');
    expect(text()).toContain('opacity: 0.4');
  });
});

describe('a table, at other engine values', () => {
  const i18n = { t: (key: string, args?: object) => `${key}${JSON.stringify(args ?? '')}` };
  const summary = (node: object) =>
    rowsSummary({ ...i18n, locale: 'en' } as never, readTableSettings(node), true);

  it('names them in the closed section, and carries them where they are written', () => {
    release.initial = { 'Item.table.cellPadding': 7, 'RowSpec.minHeight': 30 };
    expect(summary({})).toContain('"value":"7pt"');
    expect(summary({})).toContain('"value":"30pt"');
    expect(rowModeOps(P, readTableSettings({}), 'fixed')).toEqual([set(30, 'row', 'height')]);
    const read = (path: string) =>
      path === P ? { type: 'table', columns: [{}] } : path === `${P}.columns[0]` ? {} : undefined;
    expect(carriedCellFrame(read, `${P}.columns[0]`)).toEqual({
      padding: 7,
      justifyContent: 'center',
    });
  });

  it('reads the empty-table choice, and writes nothing for the engine’s own', () => {
    release.initial = { 'Item.table.emptyBehavior': 'reserve' };
    expect(readTableSettings({}).emptyBehavior).toBe('reserve');
    expect(emptyBehaviorOp(P, 'collapse', 'reserve')).toEqual(remove('emptyBehavior'));
    expect(emptyBehaviorOp(P, 'reserve', 'collapse')).toEqual(set('collapse', 'emptyBehavior'));
  });

  it.each([
    ['autoPageBreak', false],
    ['repeatHeader', false],
    ['keepTogether', true],
    ['mergeEmptyCells', true],
  ] as const)('starts %s at the engine’s state, which removes the key', (flag, state) => {
    release.initial = { [`Item.table.${flag}`]: state };
    expect(readTableSettings({})[flag]).toBe(state);
    expect(readTableSettings({ [flag]: !state })[flag]).toBe(!state);
    expect(flagToggleOp(P, flag, !state)).toEqual(remove(flag));
    expect(flagToggleOp(P, flag, state)).toEqual(set(!state, flag));
  });
});

describe('a repeat’s sheet, at other engine values', () => {
  it('fills in the engine’s order, and writes only the other one', () => {
    release.initial = { 'GridSpec.direction': 'column' };
    expect(readRepeatGrid(at({}), P).direction).toBe('column');
    expect(fillOrderOp(P, 'column')).toEqual(remove('grid', 'direction'));
    expect(fillOrderOp(P, 'row')).toEqual(set('row', 'grid', 'direction'));
  });

  it('starts where the engine starts it', () => {
    release.initial = { 'Item.repeat.breakBefore': 'auto' };
    expect(readRepeatGrid(at({}), P).startsOnNewPage).toBe(false);
    expect(readRepeatGrid(at({ breakBefore: 'page' }), P).startsOnNewPage).toBe(true);
    expect(newPageOp(P, false)).toEqual(remove('breakBefore'));
    expect(newPageOp(P, true)).toEqual(set('page', 'breakBefore'));
  });

  it('draws cut marks as the engine does', () => {
    release.initial = { 'Item.repeat.cutMarks': true };
    expect(readRepeatGrid(at({}), P).cutMarks).toBe(true);
    expect(readRepeatGrid(at({ cutMarks: false }), P).cutMarks).toBe(false);
    expect(cutMarksOp(P, true)).toEqual(remove('cutMarks'));
    expect(cutMarksOp(P, false)).toEqual(set(false, 'cutMarks'));
  });

  it('counts an unset axis at the engine’s own when it holds the sheet to 64 cells', () => {
    release.initial = { 'GridSpec.rows': 8 };
    expect(gridCountOp(P, 'columns', '8', '')).toEqual(set(8, 'grid', 'columns'));
    expect(gridCountOp(P, 'columns', '9', '')).toBeNull();
    expect(gridCountOp(P, 'rows', '64', '')).toEqual(set(64, 'grid', 'rows'));
    release.initial = { 'GridSpec.columns': 8 };
    expect(gridCountOp(P, 'rows', '9', '')).toBeNull();
  });
});

describe('a choice left unset, at another engine value', () => {
  it('is what a band repeats on, and picking it writes nothing', () => {
    release.initial = { 'Band.repeat': 'last_page' };
    expect(effectiveRepeat('')).toBe('last_page');
    expect(bandRepeatOp(P, '', 'last_page')).toBeNull();
    expect(bandRepeatOp(P, '', 'every_page')).toEqual(set('every_page', 'repeat'));
  });

  it('is a manuscript grid’s direction and line-break rules, removed when picked', () => {
    release.initial = {
      'Item.char_grid.writingMode': 'vertical_rl',
      'Item.char_grid.kinsoku': 'none',
    };
    expect(readCharGrid(at({}), P).writingMode).toBe('vertical_rl');
    expect(writingModeOp(P, 'vertical_rl')).toEqual(remove('writingMode'));
    expect(writingModeOp(P, 'horizontal_tb')).toEqual(set('horizontal_tb', 'writingMode'));
    expect(readCharGridInk(at({}), P).kinsoku).toBe('none');
    expect(kinsokuOp(P, 'none')).toEqual(remove('kinsoku'));
    expect(kinsokuOp(P, 'school')).toEqual(set('school', 'kinsoku'));
  });

  it('is how a container aligns and distributes its children', () => {
    release.initial = { 'OptBox.alignItems': 'center', 'OptBox.justifyContent': 'end' };
    const layout = containerLayoutFor(at({ type: 'container', items: [] }), P);
    expect(layout?.alignItems).toBe('center');
    expect(layout?.justifyContent).toBe('end');
  });

  it('is the page’s size, orientation and margin', () => {
    release.initial = {
      'PageSpec.size': 'A5',
      'PageSpec.orientation': 'landscape',
      'PageSpec.margin': 30,
    };
    const view = readPageView(undefined);
    expect(view).toMatchObject({
      sizeName: 'A5',
      orientation: 'landscape',
      dims: { w: 595.28, h: 419.53 },
    });
    expect(readPageView({ orientation: 'portrait' }).orientation).toBe('portrait');
    const authored = { ...view, hasOrientation: true };
    expect(orientationOp(authored, 'landscape')).toEqual({
      op: 'removeKey',
      keys: ['page', 'orientation'],
    });
    expect(orientationOp(view, 'portrait')).toEqual({
      op: 'setScalar',
      keys: ['page', 'orientation'],
      value: 'portrait',
    });
    expect(readMarginView(undefined)).toMatchObject({
      uniform: '30',
      sides: { top: '30', right: '30', bottom: '30', left: '30' },
    });
    expect(readMarginView({ margin: { top: '5mm' } }).uniform).toBe('30');
  });
});

describe('a number past the engine’s range, at another range', () => {
  const PEN: Pen = { width: 90, color: '', style: 'solid' };

  it('cuts a border and the pen to the largest border width', () => {
    release.bounds = { 'Style.borderWidth': { minimum: 0, maximum: 50 } };
    const view = readBorder(at({ type: 'rect' }), P);
    expect(presetOps(P, view, 'all', PEN)).toEqual([set(50, 'style', 'borderWidth')]);
    const setPen = vi.fn();
    render(
      <I18nProvider locale="en">
        <BorderPen pen={PEN} setPen={setPen} />
      </I18nProvider>,
    );
    fireEvent.blur(screen.getByLabelText('Line width'), { target: { value: '80' } });
    fireEvent.click(screen.getByRole('button', { name: 'Increase Line width' }));
    expect(setPen.mock.calls.map(([next]) => next(PEN).width)).toEqual([50, 50]);
  });

  it('refuses a mark’s outline and a ruling past it', () => {
    release.bounds = { 'Style.borderWidth': { minimum: 0, maximum: 50 } };
    expect(strokeWidthOp(P, '51')).toBeNull();
    expect(strokeWidthOp(P, '50')).toEqual(set(50, 'style', 'borderWidth'));
    expect(rulingWidthOp(P, '51')).toBeNull();
    expect(rulingWidthOp(P, '50')).toEqual(set(50, 'style', 'borderWidth'));
  });

  it('cuts a line to the largest width of the line’s own shape', () => {
    release.bounds = { 'LineStyle.width': { minimum: 0, maximum: 20 } };
    const view = readLineStyle(at({}), P, ['solid']);
    expect(lineStyleOps(P, view, { width: '30' })).toEqual([set(20, 'style', 'width')]);
  });

  it('refuses a letter spacing outside either end', () => {
    release.bounds = { 'Style.letterSpacing': { minimum: -5, maximum: 20 } };
    expect(letterSpacingOp(P, '', '20')).toEqual(set(20, 'style', 'letterSpacing'));
    expect(letterSpacingOp(P, '', '21')).toBeNull();
    expect(letterSpacingOp(P, '', '-5')).toEqual(set(-5, 'style', 'letterSpacing'));
    expect(letterSpacingOp(P, '', '-6')).toBeNull();
  });

  it('leaves a number alone where the engine states no largest one', () => {
    expect(capped(5000, {})).toBe(5000);
  });
});
