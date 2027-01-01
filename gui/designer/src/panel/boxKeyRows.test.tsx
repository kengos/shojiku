// The keys of an item's `box` that are rows of the key catalog: the least and the
// greatest size, and the keys the engine adds. Driven through PropertyPanel over a
// REAL editor: what each shows on each type of item and in each place, the bytes an
// edit leaves, and what a value the row cannot edit looks like.

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import {
  addCatalogKey,
  itemShape,
  releaseCatalog,
  restoreCatalog,
  shapeKey,
} from '../testkit/catalogRelease';
import { flowDocument, ITEM, itemDocument } from '../testkit/entryTable/entry';
import { UNIT_HINT_EN } from '../testkit/unitHint';
import { PropertyPanel } from './PropertyPanel';

afterEach(restoreCatalog);

function Panel({
  text,
  path = ITEM,
  capabilities,
  gridStep = 5,
}: {
  readonly text: string;
  readonly path?: string;
  readonly capabilities?: readonly string[];
  readonly gridStep?: number;
}) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <PropertyPanel
        controller={editor}
        path={path}
        capabilities={capabilities}
        gridStep={gridStep}
      />
      <button type="button" onClick={editor.undo}>
        undo
      </button>
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

const UNSHOWN = "This setting has a value that can't be shown or changed here.";
const NO_EFFECT = 'This setting has no effect here.';
const SHADE = { enum: ['light', 'dark'] };
const LIMITS = ['Min width', 'Max width', 'Min height', 'Max height'];

const doc = () => screen.getByTestId('doc').textContent;
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const press = (name: string) => fireEvent.click(button(name));
const input = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const type = (name: string, value: string) => fireEvent.blur(input(name), { target: { value } });
const select = (name: string) => screen.getByRole<HTMLSelectElement>('combobox', { name });
const group = (name: string) => screen.getByRole('group', { name });
/** The limits that have a field, in the order they are shown. */
const fields = () =>
  screen
    .getAllByRole('textbox')
    .map((field) => (field as HTMLInputElement).labels?.[0]?.textContent ?? '')
    .filter((name) => LIMITS.includes(name));

const layout = (props: Parameters<typeof Panel>[0]) => {
  const drawn = render(<Panel {...props} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Layout' }));
  return drawn;
};

/** The items that take a `box`, each with `box` written last. */
const ITEMS: Readonly<Record<string, (box: string) => string>> = {
  text: (box) => `{ type: text, text: a${box} }`,
  rect: (box) => `{ type: rect${box} }`,
  table: (box) => `{ type: table, data: { key: rows }, columns: [ { label: a } ]${box} }`,
  page_number: (box) => `{ type: page_number${box} }`,
  image: (box) => `{ type: image, src: a.png${box} }`,
  container: (box) => `{ type: container, items: []${box} }`,
  qr_code: (box) => `{ type: qr_code, text: a${box} }`,
  list: (box) => `{ type: list, data: { key: rows }, text: a${box} }`,
  char_grid: (box) => `{ type: char_grid, text: a, grid: { charsPerLine: 5, lines: 2 }${box} }`,
  ellipse: (box) => `{ type: ellipse${box} }`,
  checkbox: (box) => `{ type: checkbox${box} }`,
};
const TABLE = ITEMS.table;
const TEXT = ITEMS.text;

describe.each(Object.entries(ITEMS))('the box of a %s', (kind, item) => {
  it('has a row for a key the engine added, which is written and removed', () => {
    addCatalogKey(['OptBox'], 'shade', SHADE);
    layout({ text: itemDocument(item('')) });
    press('More layout settings');
    fireEvent.change(select('shade'), { target: { value: 'dark' } });
    expect(doc()).toContain('shade: dark');
    press('Clear shade');
    // The map goes with its last key, but for the item that is none without it.
    expect(doc()).toBe(itemDocument(item(kind === 'rect' ? ', box: {}' : '')));
    expect(document.activeElement).toBe(select('shade'));
  });

  it('has no such row while the engine has no key without a place', () => {
    layout({ text: itemDocument(item(', box: { w: 50, h: 50 }')) });
    expect(screen.queryByText(/More layout settings/)).toBeNull();
  });

  it('has a least and a greatest size, each once', () => {
    layout({ text: itemDocument(item(', box: { w: 50, h: 50, minWidth: 20 }')) });
    press('Size limits');
    expect(fields()).toEqual(LIMITS);
    type('Max height', '60mm');
    press('Clear Min width');
    expect(doc()).toBe(itemDocument(item(', box: { w: 50, h: 50, maxHeight: 60mm }')));
  });
});

describe('the least and the greatest size', () => {
  const text = (box = '') => itemDocument(TEXT(box === '' ? '' : `, box: { ${box} }`));
  const open = (box?: string, capabilities?: readonly string[], gridStep?: number) => {
    const drawn = layout({ text: text(box), capabilities, gridStep });
    press('Size limits');
    return drawn;
  };

  it.each(LIMITS)('writes %s, a share or another unit too, and × removes it', (name) => {
    const key =
      { 'Min width': 'minWidth', 'Max width': 'maxWidth' }[name] ??
      (name === 'Min height' ? 'minHeight' : 'maxHeight');
    open('w: 50');
    expect(input(name).value).toBe('');
    expect(input(name).placeholder).toBe('');
    expect(screen.queryByRole('button', { name: `Clear ${name}` })).toBeNull();
    for (const typed of ['50%', '2em', '10mm', '0', '1000000', '40']) {
      type(name, typed);
      expect(doc()).toBe(text(`w: 50, ${key}: ${typed}`));
    }
    for (const typed of ['-1', '-5%', '-2em', 'auto', 'wide', '5px', '1000001']) {
      type(name, typed);
      expect(doc(), typed).toBe(text(`w: 50, ${key}: 40`));
      expect(input(name).value).toBe('40');
    }
    press(`Clear ${name}`);
    expect(doc()).toBe(text('w: 50'));
    expect(document.activeElement).toBe(input(name));
    press('undo');
    expect(doc()).toBe(text(`w: 50, ${key}: 40`));
    type(name, '');
    expect(doc()).toBe(text('w: 50'));
  });

  it('makes the box on the first write, and leaves none', () => {
    open();
    type('Min width', '40');
    expect(doc()).toContain('minWidth: 40');
    press('Clear Min width');
    expect(doc()).toBe(text());
    press('undo');
    press('undo');
    expect(doc()).toBe(text());
  });

  it.each(['press', 'type'])(
    'leaves the box of a rectangle, which is none without it: %s',
    (how) => {
      layout({ text: itemDocument(ITEMS.rect(', box: { minWidth: 40 }')) });
      press('Size limits');
      if (how === 'press') {
        press('Clear Min width');
      } else {
        type('Min width', '');
      }
      expect(doc()).toBe(itemDocument(ITEMS.rect(', box: {}')));
      press('undo');
      expect(doc()).toBe(itemDocument(ITEMS.rect(', box: { minWidth: 40 }')));
      type('Max width', '50');
      press('Clear Min width');
      expect(doc()).toBe(itemDocument(ITEMS.rect(', box: { maxWidth: 50 }')));
    },
  );

  it('leaves an emptied box that another rectangle shares, and does not write through the alias', () => {
    const shared = (box: string) =>
      `sections:\n  body:\n    type: absolute\n    items:\n      - { type: rect, box: &b ${box} }\n      - { type: rect, box: *b }\n`;
    const { unmount } = layout({ text: shared('{ minWidth: 40 }') });
    press('Size limits');
    press('Clear Min width');
    expect(doc()).toBe(shared('{}'));
    press('undo');
    expect(doc()).toBe(shared('{ minWidth: 40 }'));
    unmount();
    layout({ text: shared('{ minWidth: 40 }'), path: 'sections.body.items[1]' });
    press('Size limits');
    press('Clear Min width');
    expect(doc()).toBe(shared('{ minWidth: 40 }'));
  });

  it('writes under a box and over a limit written as `~`', () => {
    const { unmount } = layout({ text: itemDocument(TEXT(', box: ~')) });
    press('Size limits');
    type('Min width', '40');
    expect(doc()).toContain('minWidth: 40');
    unmount();
    open('minWidth: ~');
    expect(input('Min width').value).toBe('');
    type('Min width', '40');
    expect(doc()).toBe(text('minWidth: 40'));
  });

  it('steps by the grid of the canvas, in the unit of the value, and not below 0', () => {
    open('minWidth: 4.0625');
    expect(button('Decrease Min width').disabled).toBe(true);
    press('Increase Min width');
    expect(doc()).toBe(text('minWidth: 9.0625'));
    press('Decrease Min width');
    expect(doc()).toBe(text('minWidth: 4.0625'));
    expect(button('Decrease Max width').disabled).toBe(true);
    press('Increase Max width');
    expect(doc()).toBe(text('minWidth: 4.0625, maxWidth: 5'));
    type('Max width', '10mm');
    press('Increase Max width');
    expect(doc()).toBe(text('minWidth: 4.0625, maxWidth: 11.8mm'));
  });

  it('steps by a point while the canvas has no grid', () => {
    open('minWidth: 4', undefined, 0);
    press('Increase Min width');
    expect(doc()).toBe(text('minWidth: 5'));
  });

  it('says that a share cannot be stepped', () => {
    open('minWidth: 50%');
    expect(button('Increase Min width').disabled).toBe(true);
    expect(screen.getByText(/cannot be stepped/)).toBeTruthy();
    expect(screen.getAllByText(UNIT_HINT_EN).length).toBeGreaterThan(0);
  });

  it.each(['-1', 'auto', '[ 1 ]', '2000000'])(
    'says it cannot show %s, and × removes it',
    (value) => {
      layout({ text: text(`maxHeight: ${value}`) });
      // Closed, the section says so too.
      expect(screen.getByText("Max height (can't be shown here)")).toBeTruthy();
      press('Size limits');
      expect(screen.getAllByText(UNSHOWN)).toHaveLength(1);
      expect(screen.queryByRole('textbox', { name: 'Max height' })).toBeNull();
      press('Clear Max height');
      expect(doc()).toBe(text());
      expect(document.activeElement).toBe(input('Max height'));
    },
  );

  it('follows the engine to another range', () => {
    releaseCatalog(shapeKey('OptBox', 'minWidth'), 'maximum', 100);
    open('minWidth: 60');
    type('Min width', '101');
    expect(doc()).toBe(text('minWidth: 60'));
    type('Min width', '100');
    expect(doc()).toBe(text('minWidth: 100'));
    expect(button('Increase Min width').disabled).toBe(true);
  });

  it('sums up the ones that are set while closed', () => {
    const summary = () =>
      document.getElementById(button('Size limits').getAttribute('aria-describedby') ?? '')
        ?.textContent;
    const { unmount } = layout({ text: text('maxHeight: 9, minWidth: 50%, minHeight: ~') });
    expect(summary()).toBe('Min width 50% · Max height 9pt');
    unmount();
    layout({ text: text() });
    expect(summary()).toBe('None');
  });

  it('explains the bounds behind its `?`', () => {
    layout({ text: text() });
    press('About Size limits');
    expect(screen.getByText(/^Keeps the size within these bounds/)).not.toBeNull();
  });

  it('is left out where the engine does not have it, but for the ones that are set', () => {
    const { unmount } = layout({ text: text('w: 50'), capabilities: ['box.margin'] });
    expect(screen.queryByText('Size limits')).toBeNull();
    unmount();
    open('w: 50, minWidth: 50, maxHeight: 60', ['box.margin']);
    expect(fields()).toEqual([]);
    expect(group('Min width').textContent).toBe('50pt');
    expect(screen.getAllByText(NO_EFFECT)).toHaveLength(2);
    expect(screen.queryByText('Max width')).toBeNull();
    press('Clear Min width');
    expect(document.activeElement).toBe(button('Clear Max height'));
    press('Clear Max height');
    expect(doc()).toBe(text('w: 50'));
    expect(screen.queryByText('Size limits')).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText('X'));
  });

  it('gives the focus to a field, not to the choice of a place, when the section goes', () => {
    const inContainer = (box: string) =>
      flowDocument(`{ type: container, items: [ ${TEXT(`, box: { ${box} }`)} ] }`);
    layout({
      text: inContainer('x: 1, y: 2, minWidth: 40'),
      path: 'sections.body.items[0].items[0]',
      capabilities: [],
    });
    expect(screen.getAllByRole('radio').length).toBeGreaterThan(0);
    press('Size limits');
    press('Clear Min width');
    expect(doc()).toBe(inContainer('x: 1, y: 2'));
    expect(document.activeElement).toBe(screen.getByLabelText('X'));
  });

  it('has no row where the box is no map', () => {
    layout({ text: itemDocument(TEXT(', box: 3')) });
    expect(screen.queryByText('Size limits')).toBeNull();
    expect(screen.queryByText(/More layout settings/)).toBeNull();
  });
});

describe('a table directly in a flowing body', () => {
  const text = (box = '') => flowDocument(TABLE(box === '' ? '' : `, box: { ${box} }`));

  it('has only the widths', () => {
    layout({ text: text() });
    press('Size limits');
    expect(fields()).toEqual(['Min width', 'Max width']);
    expect(screen.queryByText('Min height')).toBeNull();
    expect(screen.queryByText('Max height')).toBeNull();
  });

  it('shows a height that is set, and × removes it', () => {
    layout({ text: text('minHeight: 50') });
    expect(screen.getByText('Min height 50pt')).toBeTruthy();
    press('Size limits');
    expect(fields()).toEqual(['Min width', 'Max width']);
    expect(group('Min height').textContent).toBe('50pt');
    expect(screen.getByText(NO_EFFECT)).toBeTruthy();
    expect(screen.queryByText('Max height')).toBeNull();
    press('Clear Min height');
    expect(doc()).toBe(text());
    expect(screen.queryByText('Min height')).toBeNull();
    // The section stays, with the widths.
    expect(document.activeElement).toBe(button('Size limits'));
    press('undo');
    expect(doc()).toBe(text('minHeight: 50'));
  });
});

describe('a table on an engine that takes no box on one', () => {
  const text = (box = '') => itemDocument(TABLE(box === '' ? '' : `, box: { ${box} }`));
  const open = (box: string, capabilities: readonly string[]) => {
    addCatalogKey(['OptBox'], 'shade', SHADE);
    return layout({ text: text(box), capabilities });
  };

  it('is offered neither a limit nor an added key', () => {
    const { unmount } = open('', ['box.minmax']);
    expect(screen.queryByText('Size limits')).toBeNull();
    expect(screen.queryByText(/More layout settings/)).toBeNull();
    unmount();
    layout({ text: text(), capabilities: ['table.box', 'box.minmax'] });
    press('Size limits');
    expect(fields()).toEqual(LIMITS);
    expect(button('More layout settings')).toBeTruthy();
  });

  it('shows the ones that are set, and × removes them', () => {
    open('minWidth: 40, shade: dark', ['box.minmax']);
    press('Size limits');
    press('More layout settings (1 set)');
    expect(fields()).toEqual([]);
    expect(group('Min width').textContent).toBe('40pt');
    expect(group('shade').textContent).toBe('dark');
    expect(screen.getAllByText(NO_EFFECT)).toHaveLength(2);
    press('Clear Min width');
    press('Clear shade');
    expect(doc()).toBe(text());
  });
});

describe('where an item takes all four', () => {
  const inBody = (body: string) => `sections:\n  body: ${body}\n`;
  const inFlow = (item: string) => inBody(`{ type: flow, items: [${item}] }`);
  const LIST = 'sections.body.items[0]';

  it.each([
    ['a table in a fixed position', inBody(`{ type: absolute, items: [${TABLE('')}] }`), LIST],
    [
      'a table in a header band',
      `sections:\n  header: { items: [${TABLE('')}] }\n  body: { type: flow, items: [] }\n`,
      'sections.header.items[0]',
    ],
    [
      'a table in a container',
      inFlow(`{ type: container, items: [${TABLE('')}] }`),
      `${LIST}.items[0]`,
    ],
    [
      'a table in a grid',
      inFlow(`{ type: container, box: { type: grid, columns: 2 }, items: [${TABLE('')}] }`),
      `${LIST}.items[0]`,
    ],
    [
      'a text in the cell of a repeat',
      inFlow(`{ type: repeat, data: { key: rows }, cell: { items: [${TEXT('')}] } }`),
      `${LIST}.cell.items[0]`,
    ],
    [
      'a text in a card',
      inFlow(`{ type: repeat_flow, data: { key: rows }, item: { items: [${TEXT('')}] } }`),
      `${LIST}.item.items[0]`,
    ],
    [
      'a text in the cell of a column',
      inFlow(
        `{ type: table, data: { key: rows }, columns: [{ label: a, type: container, items: [${TEXT('')}] }] }`,
      ),
      `${LIST}.columns[0].items[0]`,
    ],
    ['a text directly in a flowing body', flowDocument(TEXT('')), LIST],
  ])('%s', (_, text, path) => {
    layout({ text, path });
    press('Size limits');
    expect(fields()).toEqual(LIMITS);
    type('Min height', '50');
    expect(doc()).toContain('minHeight: 50');
  });
});

describe('the further settings of a box', () => {
  it('have a title of their own beside those of the item', () => {
    addCatalogKey(['OptBox'], 'shade', SHADE);
    addCatalogKey(itemShape('rect'), 'tint', SHADE);
    layout({ text: itemDocument(ITEMS.rect(', box: { shade: dark }, tint: light')) });
    press('More layout settings (1 set)');
    press('More settings (1 set)');
    expect(select('shade').value).toBe('dark');
    expect(select('tint').value).toBe('light');
  });

  it('give the focus to the first field of the box when the last one goes', () => {
    addCatalogKey(['OptBox'], 'shade', { ...SHADE, 'x-shojiku-capability': 'box.shade' });
    layout({ text: itemDocument(TEXT(', box: { w: 50, shade: dark }')), capabilities: [] });
    press('More layout settings (1 set)');
    expect(group('shade').textContent).toBe('dark');
    press('Clear shade');
    expect(doc()).toBe(itemDocument(TEXT(', box: { w: 50 }')));
    expect(screen.queryByText(/More layout settings/)).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText('X'));
  });

  it('stand under the arrangement of a container’s items', () => {
    addCatalogKey(['OptBox'], 'shade', SHADE);
    layout({ text: itemDocument(ITEMS.container('')) });
    const more = button('More layout settings');
    expect(
      button('Size limits').compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getAllByRole('radio').at(-1)?.compareDocumentPosition(more)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });
});
