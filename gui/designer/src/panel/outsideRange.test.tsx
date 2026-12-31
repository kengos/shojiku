// A value the document holds outside the range of its key, in the editors made for
// one item type and the type fields: one ▲▼ click brings it back, from the end it
// is past, the button that cannot is disabled, and leaving the field as it is
// changes nothing.

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { ITEM, itemDocument } from '../testkit/entryTable/entry';
import { PropertyPanel } from './PropertyPanel';

afterEach(cleanup);

function Panel({ text, path }: { readonly text: string; readonly path: string }) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path={path} />
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

const manuscript = (grid: string) =>
  `{ type: char_grid, text: a, grid: { charsPerLine: 9, lines: 9, ${grid} } }`;
const counts = (charsPerLine: string) =>
  `{ type: char_grid, text: a, grid: { charsPerLine: ${charsPerLine}, lines: 9 } }`;
const sheet = (grid: string) =>
  `{ type: repeat, data: { key: rows }, grid: { ${grid} }, cell: { items: [] } }`;
const gapOf = (gap: string) => sheet(`columnGap: ${gap}`);
const table = (maps: string) =>
  `{ type: table, data: { key: rows }, columns: [{ label: a }], ${maps} }`;

type Name = 'Increase' | 'Decrease';

/** A field, the way to it, the document with a value in it, and for a value past
 * each end what the click towards the range writes. */
const FIELDS: readonly {
  readonly field: string;
  /** The tab or the section; the form of a column has neither. */
  readonly open?: string;
  /** What is selected; the item without it. */
  readonly select?: string;
  readonly item: (value: string) => string;
  readonly key: string;
  readonly low: readonly [value: string, back: string];
  readonly high: readonly [value: string, back: string];
}[] = [
  ...(
    [
      ['Cell size', 'cellSize'],
      ['Line gap', 'lineGap'],
      ['Cell gap', 'charGap'],
    ] as const
  ).map(([field, key]) => ({
    field,
    open: 'Layout',
    key,
    item: (value: string) => manuscript(`${key}: ${value}`),
    low: ['-1.5', '1'] as const,
    high: ['2000000', '999999'] as const,
  })),
  {
    field: 'Cells per line',
    open: 'Layout',
    key: 'charsPerLine',
    item: counts,
    low: ['-3', '2'],
    high: ['5000', '4095'],
  },
  {
    field: 'Columns',
    open: 'Layout',
    key: 'columns',
    item: (value) => sheet(`columns: ${value}`),
    low: ['0', '2'],
    high: ['100', '63'],
  },
  {
    field: 'Row height',
    open: 'Rows and cells',
    key: 'height',
    item: (value) => table(`row: { height: ${value} }`),
    low: ['-5', '1'],
    high: ['2000000', '999999'],
  },
  {
    field: 'Minimum height',
    open: 'Rows and cells',
    key: 'minHeight',
    item: (value) => table(`row: { minHeight: ${value} }`),
    low: ['-5', '1'],
    high: ['2000000', '999999'],
  },
  {
    field: 'Header row height',
    open: 'Rows and cells',
    key: 'height',
    item: (value) => table(`header: { height: ${value} }`),
    low: ['-5', '1'],
    high: ['2000000', '999999'],
  },
  {
    field: 'Font size',
    select: `${ITEM}.columns[0]`,
    key: 'fontSize',
    item: (value) =>
      `{ type: table, data: { key: rows }, columns: [{ label: a, style: { fontSize: ${value} } }] }`,
    low: ['-5', '1'],
    high: ['20000', '999'],
  },
];

const written = () => screen.getByTestId('doc').textContent;
const button = (name: Name, field: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name: `${name} ${field}` });

function open(item: string, way?: string, path = ITEM) {
  render(<Panel text={itemDocument(item)} path={path} />);
  if (way !== undefined) {
    fireEvent.click(screen.getByRole(way === 'Rows and cells' ? 'button' : 'tab', { name: way }));
  }
  for (const toggle of document.querySelectorAll('h3 button[aria-expanded="false"]')) {
    fireEvent.click(toggle);
  }
}

describe('a value outside its range', () => {
  it.each(FIELDS)(
    'comes back with one click in $field',
    ({ field, open: way, select, item, key, ...at }) => {
      for (const [[value, back], towards, away] of [
        [at.low, 'Increase', 'Decrease'],
        [at.high, 'Decrease', 'Increase'],
      ] as const) {
        open(item(value), way, select);
        expect(button(away, field).disabled, `${away} from ${value}`).toBe(true);
        fireEvent.click(button(towards, field));
        expect(written(), `${towards} from ${value}`).toMatch(new RegExp(`\\b${key}: ${back}\\b`));
        cleanup();
      }
    },
  );

  it('comes back in a gap of a repeat, whose negative one ▼ takes to 0', () => {
    open(gapOf('-5'), 'Layout');
    fireEvent.click(button('Decrease', 'Column gap'));
    expect(written()).toContain('columnGap: 0 ');
    expect(button('Decrease', 'Column gap').disabled).toBe(true);
    fireEvent.click(button('Increase', 'Column gap'));
    expect(written()).toContain('columnGap: 1 ');
  });

  it('comes back from past the largest gap of a repeat', () => {
    open(gapOf('2000000'), 'Layout');
    expect(button('Increase', 'Column gap').disabled).toBe(true);
    fireEvent.click(button('Decrease', 'Column gap'));
    expect(written()).toContain('columnGap: 999999 ');
  });

  it('stays as it is when the field is left without typing', () => {
    open(gapOf('-5'), 'Layout');
    const before = written();
    const field = screen.getByLabelText('Column gap', { selector: 'input' });
    fireEvent.focus(field);
    fireEvent.blur(field);
    expect(written()).toBe(before);
  });
});
