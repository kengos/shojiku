// The keys the engine adds: a suite gives an item type, or a table's row or
// header, a key the panel has no control for, as an engine release would, and
// the panel must show one row for it and write it. Then the rows a key gets that
// the panel cannot edit, and where the focus goes when the last of them is
// cleared.

import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import {
  addCatalogKey,
  itemShape,
  releaseCatalog,
  restoreCatalog,
} from '../testkit/catalogRelease';
import { flowDocument, ITEM } from '../testkit/entryTable/entry';
import { WIRE_ITEM_TYPES } from '../testkit/itemTypes';
import { PropertyPanel } from './PropertyPanel';

afterEach(restoreCatalog);

function Panel({ text, capabilities }: { text: string; capabilities?: readonly string[] }) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path={ITEM} capabilities={capabilities} />
      <button type="button" onClick={editor.undo}>
        undo
      </button>
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

const doc = () => screen.getByTestId('doc').textContent;
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const SHADE = { type: 'string', enum: ['soft', 'hard'] };

/** The least an item of each type is written with. */
const ITEMS: Readonly<Record<string, string>> = {
  text: 'type: text, text: a',
  rect: 'type: rect',
  line: 'type: line, from: { x: 0, y: 0 }, to: { x: 9, y: 9 }',
  table: 'type: table, data: { key: rows }, columns: [ { label: A } ]',
  page_number: 'type: page_number',
  image: 'type: image, src: a.png',
  container: 'type: container, items: []',
  repeat: 'type: repeat, data: { key: rows }, cell: { items: [] }',
  repeat_flow: 'type: repeat_flow, data: { key: rows }, item: { items: [] }',
  qr_code: 'type: qr_code, text: a',
  list: 'type: list, data: { key: rows }',
  page_break: 'type: page_break',
  char_grid: 'type: char_grid, text: a, grid: { charsPerLine: 9, lines: 9 }',
  ellipse: 'type: ellipse',
  checkbox: 'type: checkbox',
};

describe('a key the engine adds to an item type', () => {
  it.each([
    ...WIRE_ITEM_TYPES.map((type) => [type, ITEMS[type]]),
    ['text', 'type: text, spans: [ { text: a } ]'],
  ])('has one row on %s (%s), which writes it and clears it again', (type, item) => {
    addCatalogKey(itemShape(type), 'shade', SHADE);
    const text = flowDocument(`{ ${item} }`);
    render(<Panel text={text} />);
    press('More settings');
    const [row, ...others] = screen.getAllByLabelText('shade');
    expect(others).toEqual([]);
    fireEvent.change(row, { target: { value: 'soft' } });
    expect(doc()).toBe(flowDocument(`{ ${item}, shade: soft }`));
    press('Clear shade');
    expect(doc()).toBe(text);
    press('undo');
    expect(doc()).toBe(flowDocument(`{ ${item}, shade: soft }`));
  });

  it.each([
    ['rect', 'type: rect'],
    ['line', 'type: line, from: { x: 0, y: 0 }, to: { x: 9, y: 9 }'],
    ['page_break', 'type: page_break'],
  ])('comes above the name of a %s, which has no content tab', (type, item) => {
    addCatalogKey(itemShape(type), 'shade', SHADE);
    render(<Panel text={flowDocument(`{ ${item} }`)} />);
    const more = screen.getByRole('button', { name: 'More settings' });
    const name = screen.getByLabelText('Name (ID)');
    expect(more.compareDocumentPosition(name)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('comes last on the content tab, and on no other', () => {
    addCatalogKey(itemShape('text'), 'shade', SHADE);
    render(<Panel text={flowDocument('{ type: text, text: a }')} />);
    const tab = screen.getByRole('tabpanel');
    expect(within(tab).getAllByRole('button').at(-1)?.textContent).toBe('More settings');
    fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
    expect(screen.queryByText('More settings')).toBeNull();
  });

  it('cannot be cleared or emptied where the item is invalid without it', () => {
    addCatalogKey(itemShape('rect'), 'mode', { type: 'string' });
    releaseCatalog(itemShape('rect'), 'required', ['type', 'mode']);
    const text = flowDocument('{ type: rect, mode: plain }');
    render(<Panel text={text} />);
    press('More settings (1 set)');
    expect(screen.queryByRole('button', { name: 'Clear mode' })).toBeNull();
    fireEvent.blur(screen.getByLabelText('mode'), { target: { value: '' } });
    expect(doc()).toBe(text);
  });

  it('is left out of an engine without it, and has its value and × where the item sets it', () => {
    addCatalogKey(itemShape('rect'), 'shade', { ...SHADE, 'x-shojiku-capability': 'rect.shade' });
    const plain = flowDocument('{ type: rect }');
    const { unmount } = render(<Panel text={plain} capabilities={[]} />);
    expect(screen.queryByRole('button', { name: 'More settings' })).toBeNull();
    unmount();
    render(<Panel text={flowDocument('{ type: rect, shade: soft }')} capabilities={[]} />);
    press('More settings (1 set)');
    expect(screen.getByText('soft')).toBeTruthy();
    expect(screen.queryByLabelText('shade', { selector: 'select' })).toBeNull();
    press('Clear shade');
    expect(doc()).toBe(plain);
    // The disclosure went with its only row.
    expect(document.activeElement).toBe(screen.getByLabelText('Name (ID)'));
  });
});

it.each([
  ['true', 'On'],
  ['false', 'Off'],
])('says %s in words where a switch can only be removed', (value, word) => {
  addCatalogKey(itemShape('rect'), 'glow', {
    type: 'boolean',
    'x-shojiku-capability': 'rect.glow',
  });
  render(<Panel text={flowDocument(`{ type: rect, glow: ${value} }`)} capabilities={[]} />);
  press('More settings (1 set)');
  expect(screen.getByRole('group', { name: 'glow' }).textContent).toBe(word);
  press('Clear glow');
  expect(doc()).toBe(flowDocument('{ type: rect }'));
});

describe('a key the engine adds to a part of a table', () => {
  const table = (rest: string) =>
    flowDocument(`{ type: table, data: { key: rows }, columns: [ { label: A } ]${rest} }`);

  const PARTS = [
    ['row', 'RowSpec', 'More settings for body rows'],
    ['header', 'TableHeaderSpec', 'More settings for the header row'],
  ] as const;

  it.each(PARTS)('has one row for its %s, which writes it there', (part, shape, title) => {
    addCatalogKey([shape], 'shade', SHADE);
    render(<Panel text={table('')} />);
    press(/^Rows and cells/);
    press(title);
    const [row, ...others] = screen.getAllByLabelText('shade');
    expect(others).toEqual([]);
    fireEvent.change(row, { target: { value: 'hard' } });
    expect(doc()).toBe(table(`, ${part}: { shade: hard }`));
    press('Clear shade');
    expect(doc()).toBe(table(''));
  });

  it('tells the settings of the rows, of the header row and of the table apart by title', () => {
    for (const place of [['RowSpec'], ['TableHeaderSpec'], itemShape('table')]) {
      addCatalogKey(place, 'shade', SHADE);
    }
    render(<Panel text={table(', row: { shade: soft }, header: { shade: hard }')} />);
    press(/^Rows and cells/);
    const titles = screen
      .getAllByRole('button', { name: /^More settings/ })
      .map((button) => button.textContent);
    expect(titles).toEqual([
      'More settings for body rows (1 set)',
      'More settings for the header row (1 set)',
      'More settings',
    ]);
    press('More settings for the header row (1 set)');
    press('Clear shade');
    expect(doc()).toBe(table(', row: { shade: soft }'));
  });

  it.each(PARTS)('writes into a %s that is `~`, in one step', (part, shape, title) => {
    addCatalogKey([shape], 'shade', SHADE);
    const text = table(`, ${part}: ~`);
    render(<Panel text={text} />);
    press(/^Rows and cells/);
    press(title);
    fireEvent.change(screen.getByLabelText('shade'), { target: { value: 'hard' } });
    expect(doc()).toBe(table(`, ${part}: { shade: hard }`));
    press('undo');
    expect(doc()).toBe(text);
  });

  it.each(PARTS)('keeps the comment of a %s written as `~`', (part, shape, title) => {
    addCatalogKey([shape], 'shade', SHADE);
    const block = (value: string) =>
      `sections:
  body:
    type: flow
    items:
      - type: table
        data: { key: rows }
        columns: [ { label: A } ]
        ${part}:${value}
`;
    render(<Panel text={block(' ~ # keep me')} />);
    press(/^Rows and cells/);
    press(title);
    fireEvent.change(screen.getByLabelText('shade'), { target: { value: 'hard' } });
    expect(doc()).toBe(
      block(`
          # keep me
          shade: hard`),
    );
  });

  it.each(PARTS)(
    'has no row for a %s that is no map, which could not be written',
    (part, shape) => {
      addCatalogKey([shape], 'shade', SHADE);
      for (const value of ['5', '[ { shade: soft } ]']) {
        const { unmount } = render(<Panel text={table(`, ${part}: ${value}`)} />);
        press(/^Rows and cells/);
        expect(screen.queryByRole('button', { name: /^More settings/ })).toBeNull();
        unmount();
      }
    },
  );

  it('keeps the other keys of the part, and gives the focus to the section', () => {
    addCatalogKey(['RowSpec'], 'shade', { ...SHADE, 'x-shojiku-capability': 'row.shade' });
    render(<Panel text={table(', row: { height: 20, shade: soft }')} capabilities={['table']} />);
    press(/^Rows and cells/);
    press('More settings for body rows (1 set)');
    press('Clear shade');
    expect(doc()).toBe(table(', row: { height: 20 }'));
    const section = screen.getByLabelText('Cell padding').closest('section') as HTMLElement;
    expect(section.contains(document.activeElement)).toBe(true);
    expect(document.activeElement?.tagName).toBe('INPUT');
  });
});

it('leaves the declarations of an image to its link, which writes and removes them', () => {
  const image = (rest: string) => flowDocument(`{ type: image, src: a.png${rest} }`);
  render(
    <Panel
      text={image(', link: { url: "https://x.example/{no}" }, bindings: { no: { key: 請求番号 } }')}
    />,
  );
  expect(screen.queryByRole('button', { name: /^More settings/ })).toBeNull();
  expect(screen.queryByText(/can't be shown or changed here/)).toBeNull();
  fireEvent.blur(screen.getByLabelText('Link'), { target: { value: 'https://x.example/' } });
  expect(doc()).toBe(image(', link: { url: "https://x.example/" }'));
});

it('closes the further settings when another item is selected', () => {
  addCatalogKey(itemShape('rect'), 'shade', SHADE);
  const text = 'sections:\n  body:\n    items: [{ type: rect }, { type: rect }]\n';
  function Two({ path }: { path: string }) {
    const editor = useEditor(text);
    return (
      <I18nProvider locale="en">
        <PropertyPanel controller={editor} path={path} />
      </I18nProvider>
    );
  }
  const { rerender } = render(<Two path="sections.body.items[0]" />);
  press('More settings');
  expect(screen.getByLabelText('shade')).toBeTruthy();
  rerender(<Two path="sections.body.items[1]" />);
  expect(screen.queryByLabelText('shade')).toBeNull();
});
