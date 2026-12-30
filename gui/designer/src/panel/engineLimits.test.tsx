// The editors of their own that hold a value to a limit of the engine follow the
// key catalog: each case changes one limit, the way an engine release would, and
// types at the new end and past it. A refused entry writes nothing and the field
// shows the document's value again.

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { itemKey, releaseCatalog, restoreCatalog, shapeKey } from '../testkit/catalogRelease';
import { ITEM, itemDocument } from '../testkit/entryTable/entry';
import { PropertyPanel } from './PropertyPanel';

afterEach(() => {
  cleanup();
  restoreCatalog();
});

function Panel({ text, path }: { readonly text: string; readonly path: string }) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path={path} />
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

/** Opens the panel on `item`, or on what `within` names under it. */
function open(item: string, tabs: readonly string[] = [], within = '') {
  render(<Panel text={itemDocument(item)} path={`${ITEM}${within}`} />);
  for (const name of tabs) {
    fireEvent.click(screen.getByRole(name === 'Rows and cells' ? 'button' : 'tab', { name }));
  }
}

const field = (name: string) =>
  screen.getByLabelText<HTMLInputElement>(name, { selector: 'input' });
const doc = () => screen.getByTestId('doc').textContent;

/** Types `raw` in the field: `true` when the document changed. A field that
 * refused it must show the value it had. */
function takes(name: string, raw: string): boolean {
  const [before, shown] = [doc(), field(name).value];
  fireEvent.blur(field(name), { target: { value: raw } });
  const changed = doc() !== before;
  expect(field(name).value, `${name} after ${raw}`).toBe(changed ? raw : shown);
  return changed;
}

describe('the counts of a list or a grid', () => {
  it('holds a repeat to the cells of its sheet, and says how many', () => {
    releaseCatalog(['GridSpec', 'x-shojiku-max-cells'], 'max', 10);
    open('{ type: repeat, data: { key: rows }, grid: { rows: 3 }, cell: { items: [] } }', [
      'Layout',
    ]);
    expect(takes('Columns', '4')).toBe(false);
    expect(takes('Columns', '3')).toBe(true);
    expect(screen.getByText(/columns × rows to a page \(10 at most\)/)).toBeTruthy();
  });

  it('holds each count of a repeat to its own range', () => {
    releaseCatalog(shapeKey('GridSpec', 'columns'), 'maximum', 5);
    releaseCatalog(shapeKey('GridSpec', 'rows'), 'minimum', 2);
    open('{ type: repeat, data: { key: rows }, grid: {}, cell: { items: [] } }', ['Layout']);
    expect(takes('Columns', '6')).toBe(false);
    expect(takes('Rows', '1')).toBe(false);
    expect(takes('Rows', '6')).toBe(true);
    expect(takes('Columns', '5')).toBe(true);
  });

  it('holds each count of a manuscript grid to its own range', () => {
    releaseCatalog(shapeKey('CharGridSpec', 'charsPerLine'), 'maximum', 30);
    releaseCatalog(shapeKey('CharGridSpec', 'lines'), 'minimum', 3);
    open('{ type: char_grid, text: a, grid: { charsPerLine: 9, lines: 9 } }', ['Layout']);
    expect(takes('Cells per line', '31')).toBe(false);
    expect(takes('Cells per line', '30')).toBe(true);
    expect(takes('Lines', '2')).toBe(false);
    expect(takes('Lines', '31')).toBe(true);
  });

  it('stops adding ruby at the most a text takes, and says how many', () => {
    releaseCatalog(itemKey('text', 'ruby'), 'maxItems', 1);
    open('{ type: text, text: a, ruby: [{ base: a, text: b }] }');
    expect(field('New base text').disabled).toBe(true);
    expect(screen.getByText('This text can have up to 1 readings.')).toBeTruthy();
  });

  it('says nothing of the most ruby while there is room', () => {
    open('{ type: text, text: a, ruby: [{ base: a, text: b }] }');
    expect(screen.queryByText(/^This text can have up to/)).toBeNull();
  });

  it.each(['base', 'text'])(
    'holds both sides of a ruby entry to the most characters of the %s',
    (side) => {
      releaseCatalog(shapeKey('RubyPair', side), 'maxLength', 3);
      open('{ type: text, text: a, ruby: [{ base: a, text: b }] }');
      expect(takes('Reading 1', 'bbbb')).toBe(false);
      expect(screen.getByRole('status').textContent).toContain('3');
      expect(takes('Reading 1', 'bbb')).toBe(true);
      expect(takes('Base text 1', 'aaaa')).toBe(false);
    },
  );

  it('lists as many fragments as the engine draws', () => {
    releaseCatalog(itemKey('text', 'spans'), 'maxItems', 2);
    open('{ type: text, spans: [{ text: a }, { text: b }, { text: c }] }');
    expect(screen.getAllByRole('button', { name: /^Fragment \d/ })).toHaveLength(2);
  });

  it('stops adding row conditions at the most a table takes, and says how many', () => {
    releaseCatalog(shapeKey('RowSpec', 'conditionalStyles'), 'maxItems', 1);
    const rules = '[{ when: { key: a } }, { when: { key: b } }]';
    open(
      `{ type: table, data: { key: rows }, columns: [{ label: a }], row: { conditionalStyles: ${rules} } }`,
      ['Style'],
    );
    fireEvent.click(screen.getByRole('button', { name: /^Conditional formatting/ }));
    expect(screen.getByRole<HTMLButtonElement>('button', { name: '+ Add a rule' }).disabled).toBe(
      true,
    );
    expect(screen.getByText('The limit is 1 rules. Remove rules to add another.')).toBeTruthy();
    expect(screen.getByText(/only the bottom 1 rules/)).toBeTruthy();
  });

  it('holds a header group to the fewest columns it can cover', () => {
    releaseCatalog(shapeKey('HeaderGroup', 'span'), 'minimum', 2);
    open(
      '{ type: table, data: { key: rows }, columns: [{ label: a }, { label: b }, { label: c }], headerGroups: [{ label: g, span: 3 }] }',
      [],
      '.headerGroups[0]',
    );
    expect(takes('Columns covered', '1')).toBe(false);
    expect(takes('Columns covered', '2')).toBe(true);
  });
});

const MANUSCRIPT = '{ type: char_grid, text: a, grid: { charsPerLine: 9, lines: 9 } }';
const SHEET = '{ type: repeat, data: { key: rows }, grid: { rows: 3 }, cell: { items: [] } }';
const TABLE = '{ type: table, data: { key: rows }, columns: [{ label: a, width: 9 }] }';

/** A length field: its name, the item and the tab it is on, its key's node. */
interface LengthField {
  readonly name: string;
  readonly item: string;
  readonly key: readonly string[];
  readonly tabs?: readonly string[];
  readonly within?: string;
}

const LENGTHS: readonly LengthField[] = [
  ...(
    [
      ['Cell size', shapeKey('CharGridSpec', 'cellSize')],
      ['Line gap', shapeKey('CharGridSpec', 'lineGap')],
      ['Cell gap', shapeKey('CharGridSpec', 'charGap')],
      ['Ruby size', itemKey('char_grid', 'rubySize')],
    ] as const
  ).map(([name, key]) => ({ name, key, item: MANUSCRIPT, tabs: ['Layout'] })),
  { name: 'Column width', item: TABLE, key: shapeKey('Column', 'width'), within: '.columns[0]' },
  {
    name: 'Font size for fragment 1',
    item: '{ type: text, spans: [{ text: a }] }',
    key: shapeKey('Style', 'fontSize'),
  },
  {
    name: 'Column gap',
    item: SHEET,
    key: shapeKey('GridSpec', 'columnGap'),
    tabs: ['Layout'],
  },
  { name: 'Row gap', item: SHEET, key: shapeKey('GridSpec', 'rowGap'), tabs: ['Layout'] },
];

describe('the lengths', () => {
  it.each(LENGTHS)('holds $name to the range and the units of its key', (row) => {
    const { name, item, key, tabs, within } = row;
    releaseCatalog(key, 'maximum', 50);
    releaseCatalog(['Length'], 'x-shojiku-units', ['pt', 'mm', 'em']);
    open(item, tabs, within);
    expect(takes(name, 'abc')).toBe(false);
    expect(takes(name, '51')).toBe(false);
    expect(takes(name, '50')).toBe(true);
    expect(takes(name, '5cm')).toBe(false);
    expect(takes(name, '5%')).toBe(false);
    expect(takes(name, '2em')).toBe(true);
    expect(takes(name, '4mm')).toBe(true);
  });

  // These take no relative length, whatever the engine does.
  it.each([
    ['Minimum height', 'minHeight', shapeKey('RowSpec', 'minHeight')],
    ['Row height', 'height', shapeKey('RowSpec', 'height')],
    ['Header row height', 'height', shapeKey('TableHeaderSpec', 'height')],
  ] as const)('holds %s to the range of its key', (name, authored, key) => {
    releaseCatalog(key, 'maximum', 50);
    open(`{ type: table, data: { key: rows }, columns: [{ label: a }], row: { ${authored}: 9 } }`, [
      'Rows and cells',
    ]);
    expect(takes(name, '51')).toBe(false);
    expect(takes(name, '50')).toBe(true);
    expect(takes(name, '2em')).toBe(false);
    expect(takes(name, '4mm')).toBe(true);
  });

  it('holds the ruby size of a text to its key, and takes no percentage', () => {
    releaseCatalog(itemKey('text', 'rubySize'), 'maximum', 50);
    open('{ type: text, text: a, ruby: [{ base: a, text: b }] }');
    expect(takes('Ruby size', '51')).toBe(false);
    expect(takes('Ruby size', '50')).toBe(true);
    expect(takes('Ruby size', '50%')).toBe(false);
  });

  it('holds the space inside a circle to its key, and takes no sign', () => {
    releaseCatalog(shapeKey('TextMark', 'padding'), 'maximum', 50);
    open('{ type: text, text: a, mark: { shape: circle } }');
    expect(takes('Space between text and circle', '51')).toBe(false);
    expect(takes('Space between text and circle', '50')).toBe(true);
    expect(takes('Space between text and circle', '-1')).toBe(false);
  });
});
