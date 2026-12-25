// What an empty panel field states while its key is unset, and what the first
// ▲ click writes from there. The value belongs to the engine, so each one is
// spelled out here rather than read from anywhere. The last group holds the
// values that sit beside "unset": one that is authored, blank or not a number.

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { unitHintsFor } from '../testkit/unitHint';
import { PropertyPanel } from './PropertyPanel';

const FIRST = 'sections.body.items[0]';

/** One field: what the document holds, where the field is, and what it says. */
interface Field {
  readonly items: readonly string[];
  /** The selected path (the first item when left out). */
  readonly path?: string;
  readonly tab?: string;
  readonly label: string;
  /** The body's own `gap`, where the case is about it. */
  readonly gap?: string;
  /** What the empty field states. */
  readonly shown: string;
  /** What one ▲ click adds to the document; left out where ▲ is off. */
  readonly stepped?: string;
}

const TABLE = '{ type: table, data: { key: rows }, columns: [{ label: A }] }';
const REPEAT = '{ type: repeat, data: { key: rows }, grid: {}, items: [] }';
const CARDS = '{ type: repeat_flow, data: { key: rows }, items: [] }';
const ROW = '{ type: container, box: { direction: row }, items: [] }';
const GRID =
  '{ type: container, box: { type: grid, columns: 2 }, items: [{ type: text, text: a }] }';
const TEXT = '{ type: text, text: a }';
const PAPER = '{ type: char_grid, text: a, grid: { charsPerLine: 5, lines: 2 } }';
const LINE = '{ type: line, from: { x: 0, y: 0 }, to: { item: a, edge: left } }';

const FIELDS: readonly (readonly [string, Field])[] = [
  [
    'a table’s cell padding',
    { items: [TABLE], label: 'Cell padding', shown: '4', stepped: 'cellPadding: 5' },
  ],
  [
    'a table’s row floor',
    { items: [TABLE], label: 'Minimum height', shown: '24', stepped: 'minHeight: 25' },
  ],
  [
    'a repeat’s columns',
    { items: [REPEAT], tab: 'Layout', label: 'Columns', shown: '1', stepped: 'columns: 2' },
  ],
  [
    'a repeat’s rows',
    { items: [REPEAT], tab: 'Layout', label: 'Rows', shown: '1', stepped: 'rows: 2' },
  ],
  ['a repeat’s column gap', { items: [REPEAT], tab: 'Layout', label: 'Column gap', shown: '0' }],
  [
    'the space between cards',
    { items: [CARDS], label: 'Space between cards', shown: '0', stepped: 'gap: 1' },
  ],
  [
    'the space between body items',
    {
      items: [],
      path: 'sections.body',
      label: 'Space between items',
      shown: '0',
      stepped: 'gap: 1',
    },
  ],
  [
    'a row’s spacing',
    { items: [ROW], tab: 'Layout', label: 'Spacing', shown: '0', stepped: 'gap: 1' },
  ],
  [
    'a grid’s column spacing',
    { items: [GRID], tab: 'Layout', label: 'Column spacing', shown: '0', stepped: 'columnGap: 1' },
  ],
  [
    'the columns a grid child covers',
    {
      items: [GRID],
      path: `${FIRST}.items[0]`,
      tab: 'Layout',
      label: 'Cells across',
      shown: '1',
      stepped: 'columnSpan: 2',
    },
  ],
  [
    'the rows a grid child covers',
    {
      items: [GRID],
      path: `${FIRST}.items[0]`,
      tab: 'Layout',
      label: 'Cells down',
      shown: '1',
      stepped: 'rowSpan: 2',
    },
  ],
  [
    'a padding on all sides',
    {
      items: [TEXT],
      tab: 'Layout',
      label: 'Padding (all sides)',
      shown: '0',
      stepped: 'padding: 1',
    },
  ],
  [
    'one side of an unset margin',
    {
      items: [TEXT],
      tab: 'Layout',
      label: 'Margin: Top',
      shown: '0',
      stepped: 'margin: { top: 1 }',
    },
  ],
  [
    'one side left out of a padding',
    {
      items: ['{ type: text, text: a, box: { padding: { left: 3 } } }'],
      tab: 'Layout',
      label: 'Padding: Top',
      shown: '0',
      stepped: 'top: 1',
    },
  ],
  [
    'a margin side that may be auto',
    { items: [TEXT], tab: 'Layout', label: 'Margin: Left', shown: '0' },
  ],
  [
    'a manuscript grid’s line gap',
    { items: [PAPER], tab: 'Layout', label: 'Line gap', shown: '0' },
  ],
  [
    'a manuscript grid’s cell gap',
    { items: [PAPER], tab: 'Layout', label: 'Cell gap', shown: '0' },
  ],
  [
    'an anchored line end’s offset',
    {
      items: [LINE],
      tab: 'Layout',
      label: 'End offset X',
      shown: '0',
      stepped: 'offset: { x: 1 }',
    },
  ],
  [
    'a text’s letter spacing',
    {
      items: [TEXT],
      tab: 'Style',
      label: 'Letter spacing',
      shown: '0',
      stepped: 'letterSpacing: 0.5',
    },
  ],
  ['a text’s opacity', { items: [TEXT], tab: 'Style', label: 'Opacity', shown: '100' }],
  ['a line’s opacity', { items: [LINE], tab: 'Style', label: 'Opacity', shown: '100' }],
  [
    'a page number’s pattern',
    { items: ['{ type: page_number }'], label: 'Pattern', shown: '{page} / {pages}' },
  ],
  [
    'the space round a circled text',
    {
      items: ['{ type: text, text: a, mark: {} }'],
      label: 'Space between text and circle',
      shown: '0.4em',
    },
  ],
];

function Panel({ items, path = FIRST, gap }: Pick<Field, 'items' | 'path' | 'gap'>) {
  const list = items.map((item) => `\n      - ${item}`).join('');
  const editor = useEditor(
    `sections:\n  body:\n    type: flow\n${gap === undefined ? '' : `    gap: ${gap}\n`}    items:${list === '' ? ' []' : list}\n`,
  );
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path={path} />
      <output>{editor.text}</output>
    </I18nProvider>
  );
}

/** The field, with its tab open and every section in it unfolded. */
function field({ items, path, gap, tab, label }: Field): HTMLInputElement {
  const { container } = render(<Panel items={items} path={path} gap={gap} />);
  if (tab !== undefined) {
    fireEvent.click(screen.getByRole('tab', { name: tab }));
  }
  for (const toggle of container.querySelectorAll('h3 button[aria-expanded="false"]')) {
    fireEvent.click(toggle);
  }
  return screen.getByLabelText(label, { selector: 'input' }) as HTMLInputElement;
}

describe('an empty field', () => {
  it.each(FIELDS)('states what unset means for %s', (_, expected) => {
    const input = field(expected);
    expect(input.value).toBe('');
    expect(input.placeholder).toBe(expected.shown);
  });

  it.each(FIELDS.filter(([, { stepped }]) => stepped !== undefined))(
    'steps up from there for %s',
    (_, expected) => {
      field(expected);
      fireEvent.click(screen.getByRole('button', { name: `Increase ${expected.label}` }));
      expect(screen.getByRole('status').textContent).toContain(expected.stepped);
    },
  );
});

describe('a field beside an unset one', () => {
  const layout = { tab: 'Layout' };
  const increase = (label: string) =>
    screen.getByRole('button', { name: `Increase ${label}` }) as HTMLButtonElement;
  const grid = (gap: string) => [
    `{ type: container, box: { type: grid, columns: 2, gap: ${gap} }, items: [] }`,
  ];
  const opaque = (value: string) => [`{ type: text, text: a, style: { opacity: ${value} } }`];

  /** The three places a single `gap` key sits, each authored with one. */
  const spacings: readonly (readonly [string, (gap: string) => Omit<Field, 'shown'>])[] = [
    [
      'a row',
      (gap) => ({
        items: [`{ type: container, box: { direction: row, gap: ${gap} } }`],
        tab: 'Layout',
        label: 'Spacing',
      }),
    ],
    [
      'the cards',
      (gap) => ({
        items: [`{ type: repeat_flow, data: { key: rows }, gap: ${gap}, items: [] }`],
        label: 'Space between cards',
      }),
    ],
    [
      'the body',
      (gap) => ({ items: [], gap, path: 'sections.body', label: 'Space between items' }),
    ],
  ];

  describe.each(spacings)('the spacing of %s', (_, spacing) => {
    it.each([
      ['5', 'gap: 6'],
      ["' '", 'gap: 1'],
    ])('steps up from %s', (gap, stepped) => {
      const at = spacing(gap);
      field({ ...at, shown: '' });
      fireEvent.click(increase(at.label));
      expect(screen.getByRole('status').textContent).toContain(stepped);
    });

    it('cannot step a share of the page', () => {
      const at = spacing('10%');
      field({ ...at, shown: '' });
      expect(increase(at.label).disabled).toBe(true);
    });
  });

  it.each([
    ["' '", false],
    ['many', true],
  ])('can step a repeat’s columns of %s unless it is no number', (columns, stuck) => {
    const items = [
      `{ type: repeat, data: { key: rows }, grid: { columns: ${columns} }, items: [] }`,
    ];
    field({ ...layout, items, label: 'Columns', shown: '' });
    expect(increase('Columns').disabled).toBe(stuck);
  });

  it.each(spacings.slice(1))('names the other units the spacing of %s takes', (_, spacing) => {
    const at = spacing('5');
    field({ ...at, shown: '' });
    expect(unitHintsFor(at.label).length).toBeGreaterThan(0);
  });

  it('names the other units a repeat’s gap takes', () => {
    field({ ...layout, items: [REPEAT], label: 'Column gap', shown: '0' });
    expect(unitHintsFor('Column gap').length).toBeGreaterThan(0);
  });

  it('steps an authored span from its own value', () => {
    const items = [
      '{ type: container, box: { type: grid, columns: 2 }, items: [{ type: text, text: a, box: { rowSpan: 2 } }] }',
    ];
    field({ ...layout, items, path: `${FIRST}.items[0]`, label: 'Cells down', shown: '' });
    fireEvent.click(increase('Cells down'));
    expect(screen.getByRole('status').textContent).toContain('rowSpan: 3');
  });

  it('goes back to the engine’s space round a circle by leaving the key out', () => {
    const label = 'Space between text and circle';
    field({ items: ['{ type: text, text: a, mark: { padding: 3 } }'], label, shown: '' });
    fireEvent.click(screen.getByRole('button', { name: `Choose a value for ${label}` }));
    fireEvent.click(screen.getAllByRole('menuitem')[0]);
    expect(screen.getByRole('status').textContent).toContain('mark: {}');
  });

  it.each([
    ['5', '5', false],
    ["' '", '0', false],
    ['10%', '10%', true],
  ])('states a grid’s shared gap of %s on each axis', (gap, shown, stuck) => {
    const input = field({ ...layout, items: grid(gap), label: 'Column spacing', shown });
    expect(input.placeholder).toBe(shown);
    expect(increase('Column spacing').disabled).toBe(stuck);
  });

  it('names the other units a grid’s spacing takes', () => {
    field({ ...layout, items: [GRID], label: 'Column spacing', shown: '0' });
    expect(unitHintsFor('Column spacing').length).toBeGreaterThan(0);
  });

  it('states no value for all sides when the sides differ', () => {
    const items = ['{ type: text, text: a, box: { padding: { left: 3 } } }'];
    const input = field({ ...layout, items, label: 'Padding (all sides)', shown: '' });
    expect(input.placeholder).toBe('');
  });

  it.each([
    ['0', false],
    ['1', false],
    ['heavy', true],
  ])('can step an opacity of %s unless it is no number', (value, stuck) => {
    field({ items: opaque(value), tab: 'Style', label: 'Opacity', shown: '' });
    expect(increase('Opacity').disabled).toBe(stuck);
  });

  it.each([
    ['0', 'height: 25'],
    ['30', 'height: 31'],
  ])('steps a header row from a row floor of %s', (minHeight, stepped) => {
    const items = [`{ type: table, data: { key: rows }, row: { minHeight: ${minHeight} } }`];
    field({ items, label: 'Header row height', shown: '' });
    fireEvent.click(increase('Header row height'));
    expect(screen.getByRole('status').textContent).toContain(stepped);
  });
});
