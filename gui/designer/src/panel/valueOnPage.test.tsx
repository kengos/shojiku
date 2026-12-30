// What the fields of a table's parts, and of a char_grid, show for a key they do
// not set: the value the page has there, over the document's own layers and the
// engine's order of them.

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { PropertyPanel } from './PropertyPanel';
import { RowConditionsSection } from './RowConditions';
import { readRawEntries } from './rowConditionsModel';

const T = 'sections.body.items[0]';

interface PanelProps {
  readonly item: object;
  /** The path of the selection; the item when left out. */
  readonly path?: string;
  readonly root?: object;
  readonly capabilities?: readonly string[];
}

function Panel({ item, path = T, root, capabilities }: PanelProps) {
  const editor = useEditor(
    JSON.stringify({ ...root, sections: { body: { type: 'flow', items: [item] } } }),
  );
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path={path} capabilities={capabilities} />
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

const show = (item: object, options: Omit<PanelProps, 'item'> = {}) =>
  render(<Panel item={item} {...options} />);

const checked = (group: string) =>
  [...screen.getByRole('group', { name: group }).querySelectorAll('input')]
    .filter((input) => input.checked)
    .map((input) => input.closest('label')?.textContent);

const COLUMNS = [{}, { type: 'qr_code' }, { type: 'image' }, { cell: { items: [] } }];
const [TEXT, QR, IMAGE, CELL] = [0, 1, 2, 3].map((at) => `${T}.columns[${at}]`);

function table(header: object, row: object, own: object = {}) {
  return {
    type: 'table',
    style: own,
    header: { style: header },
    row: { style: row },
    columns: COLUMNS,
  };
}

describe('a column’s alignment', () => {
  const doc = table({ textAlign: 'center' }, { textAlign: 'right' });

  it.each([
    ['text', TEXT, 'Right'],
    ['QR codes', QR, 'Center'],
    ['images', IMAGE, 'Center'],
    ['cells', CELL, 'Right'],
  ])('is what a column of %s takes from the row it follows', (_, path, word) => {
    show(doc, { path });
    expect(checked('Text alignment')).toEqual([word]);
  });

  it.each([
    ['text', TEXT, 'Bottom'],
    ['QR codes', QR, 'Top'],
    ['images', IMAGE, 'Top'],
    ['cells', CELL, 'Top'],
  ])('is read the same way down the page in a column of %s', (_, path, word) => {
    show(table({ verticalAlign: 'top' }, {}, { verticalAlign: 'bottom' }), { path });
    expect(checked('Vertical alignment')).toEqual([word]);
  });

  it.each([
    ['QR codes', QR],
    ['images', IMAGE],
  ])('is said to be the label’s in a column of %s', (_, path) => {
    const drawn =
      'QR codes and images are drawn centred in the cell. Background applies to the cells;';
    const { unmount } = show(doc, { path });
    expect(
      screen.getByText(
        `${drawn} Text alignment and Vertical alignment apply to this column’s header label.`,
      ),
    ).not.toBeNull();
    unmount();
    show(doc, { path, capabilities: [] });
    expect(
      screen.getByText(`${drawn} Text alignment applies to this column’s header label.`),
    ).not.toBeNull();
  });

  it('is said to reach the label, and down the page nothing else, in a column of cells', () => {
    const { unmount } = show(doc, { path: CELL });
    expect(
      screen.getByText(
        'Applies to what is placed in this column’s cells. Text alignment also applies to this column’s header label; Vertical alignment applies to that label only.',
      ),
    ).not.toBeNull();
    unmount();
    const plain = /^Applies to this column’s body cells\./;
    const old = show(doc, { path: CELL, capabilities: [] });
    expect(screen.getByText(plain)).not.toBeNull();
    old.unmount();
    show(doc, { path: TEXT });
    expect(screen.getByText(plain)).not.toBeNull();
  });

  it('passes the table by on an engine that does not look there', () => {
    const capabilities = ['table.header.style.verticalAlign'];
    const doc = table({ verticalAlign: 'top' }, {}, { verticalAlign: 'bottom' });
    const { unmount } = show(doc, { path: TEXT, capabilities });
    expect(checked('Vertical alignment')).toEqual(['Middle']);
    unmount();
    show(doc, { path: QR, capabilities });
    expect(checked('Vertical alignment')).toEqual(['Top']);
  });
});

describe('the `?` of a column’s alignment', () => {
  const doc = table({ textAlign: 'center', verticalAlign: 'top' }, { textAlign: 'right' });
  const said = (title: string) => {
    const button = screen.queryByRole('button', { name: `About ${title}` });
    if (button !== null) {
      fireEvent.click(button);
    }
    return screen.queryByText(/^The column label becomes/)?.textContent;
  };

  it('says what the heading gets instead, across and down', () => {
    const { unmount } = show(doc, { path: TEXT });
    expect(said('Text alignment')).toBe('The column label becomes "Center".');
    unmount();
    show(doc, { path: TEXT });
    expect(said('Vertical alignment')).toBe('The column label becomes "Top".');
  });

  it('is there for a column of cells, and not for one whose heading alone aligns', () => {
    const { unmount } = show(doc, { path: CELL });
    expect(said('Text alignment')).toBe('The column label becomes "Center".');
    unmount();
    show(doc, { path: QR });
    expect(said('Text alignment')).toBeUndefined();
  });

  it('is gone where the column sets it, or both follow the table', () => {
    const own = { ...doc, columns: [{ style: { textAlign: 'right' } }] };
    const { unmount } = show(own, { path: TEXT });
    expect(said('Text alignment')).toBeUndefined();
    unmount();
    show(table({}, {}, { textAlign: 'right' }), { path: TEXT });
    expect(said('Text alignment')).toBeUndefined();
  });
});

it('gives a header group the table’s size, not the header row’s', () => {
  show(
    { ...table({ fontSize: 14 }, {}, { fontSize: 12 }), headerGroups: [{ label: 'A' }] },
    { path: `${T}.headerGroups[0]` },
  );
  expect(screen.getByLabelText<HTMLInputElement>('Font size').value).toBe('12');
});

it('shows no fill of a named style on a column of cells, which draws none', () => {
  const doc = {
    type: 'table',
    columns: [{ styleNames: ['tint'], cell: { items: [] } }, { styleNames: ['tint'] }],
  };
  const root = { styles: { tint: { backgroundColor: '#eef2ff' } } };
  const { unmount } = show(doc, { path: `${T}.columns[1]`, root });
  expect(screen.queryByText('#eef2ff')).not.toBeNull();
  unmount();
  show(doc, { path: `${T}.columns[0]`, root });
  expect(screen.queryByText('#eef2ff')).toBeNull();
});

describe('a row condition', () => {
  interface RuleProps {
    readonly row: object;
    readonly style?: object;
    readonly capabilities?: readonly string[];
  }
  function Rule({ row, style, capabilities }: RuleProps) {
    const editor = useEditor(
      JSON.stringify({
        sections: { body: { type: 'flow', items: [{ type: 'table', style, row }] } },
      }),
    );
    return (
      <I18nProvider locale="en">
        <RowConditionsSection
          path={T}
          controller={editor}
          entries={readRawEntries(editor.read, T)}
          options={[]}
          floor={{ fontSize: '10.5' }}
          host={{
            fontFamilies: [],
            params: '',
            dataKey: 'rows',
            verticalAlign: true,
            capabilities,
          }}
        />
        <pre data-testid="doc">{editor.text}</pre>
      </I18nProvider>
    );
  }
  const open = (row: object, props: Omit<RuleProps, 'row'> = {}) => {
    render(<Rule row={row} {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /^When late/ }));
  };
  const when = { key: 'late' };

  it('shows the body row’s background, which its rows keep', () => {
    open({ style: { backgroundColor: '#fee2e2' }, conditionalStyles: [{ when }] });
    expect(screen.getByText('#fee2e2')).not.toBeNull();
  });

  it('shows what the engine starts at, over the layers the engine at hand looks at', () => {
    const style = { verticalAlign: 'bottom' };
    open({ conditionalStyles: [{ when }] }, { style, capabilities: [] });
    expect(screen.getByLabelText<HTMLInputElement>('Font size').value).toBe('10.5');
    expect(checked('Vertical alignment')).toEqual(['Middle']);
  });

  it('shows no background of the table or of every other row', () => {
    open({ alternateStyle: { backgroundColor: '#fee2e2' }, conditionalStyles: [{ when }] });
    expect(screen.queryByText('#fee2e2')).toBeNull();
  });
});

it('names a text’s alignment across the page, whatever a key it does not have says', () => {
  show({ type: 'text', text: 'a', writingMode: 'vertical_rl' });
  fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
  const select = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Text alignment' });
  expect(select.options[0].textContent).toBe('Left (not set)');
});

describe('a char_grid', () => {
  const grid = {
    type: 'char_grid',
    writingMode: 'vertical_rl',
    grid: { charsPerLine: 5, lines: 2 },
  };
  const inside = (style: object) => {
    show({ type: 'container', style, items: [grid] }, { path: `${T}.items[0]` });
    fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
  };

  it('says Off where what it sits in turns every character, which it cannot', () => {
    inside({ textCombineUpright: 'all' });
    fireEvent.click(screen.getByRole('button', { name: 'Vertical text & line breaks' }));
    const select = screen.getByRole<HTMLSelectElement>('combobox', {
      name: 'Horizontal in vertical',
    });
    expect(select.options[0].textContent).toBe('Off (not set)');
    expect(screen.queryByText('Inherited from the level above')).toBeNull();
  });

  it('starts its lines where it does, not where the container’s text does', () => {
    inside({ textAlign: 'right' });
    const select = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Text alignment' });
    expect(select.options[0].textContent).toBe('Top (not set)');
  });
});
