// The fields of a box made by hand: its place and size, wherever the panel shows
// them. Driven through PropertyPanel over a REAL editor: what an entry leaves in the
// document, what is refused, and the range and units they follow.

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { EditorController } from '../editor/useEditor';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { releaseCatalog, restoreCatalog, shapeKey } from '../testkit/catalogRelease';
import { ITEM, itemDocument } from '../testkit/entryTable/entry';
import { NoEffectValues } from './NoEffectValues';
import { PropertyPanel } from './PropertyPanel';

afterEach(restoreCatalog);

interface PanelProps {
  readonly text: string;
  readonly path?: string;
  readonly capabilities?: readonly string[];
}

function Panel({ text, path = ITEM, capabilities }: PanelProps) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path={path} capabilities={capabilities} gridStep={5} />
      <button type="button" onClick={editor.undo}>
        undo
      </button>
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

const doc = () => screen.getByTestId('doc').textContent;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const input = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const type = (name: string, value: string) => fireEvent.blur(input(name), { target: { value } });
const layout = (props: PanelProps) => {
  const drawn = render(<Panel {...props} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Layout' }));
  return drawn;
};

const AXES = [
  ['X', 'x'],
  ['Y', 'y'],
  ['Width', 'w'],
  ['Height', 'h'],
] as const;

const text = (box: string) => itemDocument(`{ type: text, text: a, box: { ${box} } }`);
const body = (box: string) => `sections:\n  body:\n    type: flow\n    box:\n${box}    items: []\n`;

describe.each(AXES)('%s', (name, key) => {
  const whole = (value: string) =>
    AXES.map(([, axis]) => `      ${axis}: ${axis === key ? value : 5}\n`).join('');

  it('of an item is not written where the engine cannot read the entry or ignores it', () => {
    layout({ text: text(`${key}: 7`) });
    for (const typed of ['abc', 'auto', '5px', '1000001', '-1000001', '40000cm']) {
      type(name, typed);
      expect(doc(), typed).toBe(text(`${key}: 7`));
      expect(input(name).value).toBe('7');
    }
    for (const typed of ['50%', '2em', '-5%', '10mm', '-3', '0', '1000000']) {
      type(name, typed);
      expect(doc()).toBe(text(`${key}: ${typed}`));
    }
  });

  it('of the body is held to the same, and the other three stay', () => {
    render(<Panel text={body(whole('7'))} path="sections.body" />);
    type(name, 'abc');
    type(name, '2000000');
    expect(doc()).toBe(body(whole('7')));
    expect(input(name).value).toBe('7');
    type(name, '20%');
    expect(doc()).toBe(body(whole('20%')));
  });

  it('of an item and of the body follow the engine to another range and other units', () => {
    releaseCatalog(['Length'], 'x-shojiku-units', ['pt', 'mm']);
    releaseCatalog(shapeKey('OptBox', key), 'maximum', 100);
    releaseCatalog(shapeKey('BoxSpec', key), 'maximum', 50);
    const { unmount } = layout({ text: text(`${key}: 7`) });
    for (const typed of ['101', '5%', '1in']) {
      type(name, typed);
    }
    expect(doc()).toBe(text(`${key}: 7`));
    type(name, '99');
    press(`Increase ${name}`);
    expect(doc()).toBe(text(`${key}: 99`));
    unmount();
    render(<Panel text={body(whole('7'))} path="sections.body" />);
    type(name, '51');
    expect(doc()).toBe(body(whole('7')));
    type(name, '50');
    press(`Increase ${name}`);
    expect(doc()).toBe(body(whole('50')));
  });

  it('comes back from past the range by its buttons', () => {
    layout({ text: text(`${key}: 2000000`) });
    press(`Decrease ${name}`);
    expect(doc()).toBe(text(`${key}: 999995`));
  });
});

describe('a card', () => {
  it('holds its size to the range of a box', () => {
    const card = (box: string) =>
      itemDocument(`{ type: repeat_flow, data: { key: rows }, item: { items: []${box} } }`);
    render(<Panel text={card(', box: { w: 7 }')} path={`${ITEM}.item`} />);
    type('Width', 'abc');
    expect(doc()).toBe(card(', box: { w: 7 }'));
    type('Width', '');
    expect(doc()).toBe(card(''));
  });
});

// The engine refuses a rectangle without its `box`, so clearing the last key of one
// leaves the box empty. Another item loses the empty box.
describe.each([
  ['rect', ', box: {}'],
  ['text', ''],
])('the last key of the box of a %s', (kind, left) => {
  const inOwner = (owner: string, rest: string) =>
    itemDocument(
      `{ type: container, box: { ${owner} }, items: [ { type: ${kind}, id: a${rest} } ] }`,
    );
  const cleared = (owner: string, box: string, clear: () => void, path = `${ITEM}.items[0]`) => {
    const drawn = layout({ text: inOwner(owner, `, box: { ${box} }`), path });
    clear();
    expect(doc()).toBe(inOwner(owner, left));
    press('undo');
    expect(doc()).toBe(inOwner(owner, `, box: { ${box} }`));
    drawn.unmount();
  };

  it('goes from the fields of the item', () => {
    const auto = () => fireEvent.click(screen.getByRole('radio', { name: 'Auto' }));
    const margin = (label: string) => () => {
      press('Spacing');
      fireEvent.blur(screen.getByLabelText(label), { target: { value: '' } });
    };
    cleared('direction: row', 'w: 7', () => type('Width', ''));
    cleared('direction: row', 'h: 7', () => type('Height', ''));
    cleared('direction: row', 'x: 7', auto);
    cleared('direction: row', 'x: 7, y: 8', auto);
    cleared('direction: row', 'margin: 7', margin('Margin (all sides)'));
    cleared('direction: row', 'margin: { left: 7 }', margin('Margin: Left'));
    cleared('type: grid, columns: 3', 'columnSpan: 2', () => type('Cells across', ''));
  });

  it('goes from the fields of its container', () => {
    cleared('direction: row', 'flexGrow: 2', () => type('Ratio 1', ''), ITEM);
    cleared(
      'direction: row',
      'flexBasis: 0',
      () => fireEvent.click(screen.getByRole('checkbox')),
      ITEM,
    );
  });
});

const NO_EFFECT = 'This setting has no effect here.';
const said = (name: string) => screen.getByRole('group', { name }).textContent;
const focused = () => document.activeElement;
const axisFields = () =>
  AXES.map(([name]) => name).filter((name) => screen.queryByRole('textbox', { name }) !== null);
const button = (name: string) => screen.getByRole('button', { name });

describe('a table on an engine that takes no box on one', () => {
  const OLD = ['box.padding', 'box.margin', 'grid.span', 'box.grid'];
  const table = (box = '') =>
    itemDocument(`{ type: table, data: { key: rows }, columns: []${box} }`);

  it('has no field for its place, its size and its spacing', () => {
    const { unmount } = layout({ text: table(), capabilities: OLD });
    expect(axisFields()).toEqual([]);
    expect(screen.getByText('Not available in this version.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Spacing' })).toBeNull();
    unmount();
    layout({ text: table(), capabilities: [...OLD, 'table.box'] });
    expect(axisFields()).toEqual(['X', 'Y', 'Width', 'Height']);
    expect(button('Spacing')).toBeTruthy();
  });

  it('shows what is set, and × removes it', () => {
    const box = ', box: { w: 50%, h: [1], padding: 3, margin: { top: 2 } }';
    layout({ text: table(box), capabilities: OLD });
    expect(axisFields()).toEqual([]);
    expect(screen.queryByText('Not available in this version.')).toBeNull();
    expect(said('Width')).toBe('50%');
    expect(said('Height')).toBe("This setting has a value that can't be shown or changed here.");
    press('Clear Width');
    expect(focused()).toBe(button('Clear Height'));
    press('Clear Height');
    // With no field to go to, the focus goes to the `?` of the heading.
    expect(focused()).toBe(button('Where coordinates start'));
    press('Spacing');
    expect(screen.queryByLabelText('Padding: Left')).toBeNull();
    expect(screen.queryByLabelText('Margin: Left')).toBeNull();
    expect(screen.getAllByText(NO_EFFECT)).toHaveLength(2);
    expect(said('Padding')).toBe('3');
    press('Clear Padding');
    expect(focused()).toBe(button('Clear Margin'));
    press('Clear Margin');
    expect(doc()).toBe(table());
    expect(screen.queryByRole('button', { name: 'Spacing' })).toBeNull();
    expect(focused()).toBe(button('Where coordinates start'));
    press('undo');
    expect(doc()).toBe(table(', box: { margin: { top: 2 } }'));
  });

  it('is offered no mode and no span in a grid, where a set span can be removed', () => {
    const inGrid = (box = '') =>
      itemDocument(
        `{ type: container, box: { type: grid, columns: 3 }, items: [ { type: table, data: { key: rows }, columns: []${box} } ] }`,
      );
    const path = `${ITEM}.items[0]`;
    const { unmount } = layout({ text: inGrid(), path, capabilities: OLD });
    expect(screen.queryByRole('group', { name: 'Placement' })).toBeNull();
    expect(screen.queryByText('Cell size in the grid')).toBeNull();
    unmount();
    layout({ text: inGrid(', box: { columnSpan: 2, rowSpan: 3 }'), path, capabilities: OLD });
    expect(screen.queryByRole('textbox', { name: 'Cells across' })).toBeNull();
    expect(said('Cells across')).toBe('2');
    press('Clear Cells across');
    expect(focused()).toBe(button('Clear Cells down'));
    press('Clear Cells down');
    expect(doc()).toBe(inGrid());
    expect(focused()).toBe(button('Where coordinates start'));
  });
});

describe('a key of the box that the engine does not have', () => {
  it('is shown while it is set: a margin on an item, beside its padding', () => {
    const { unmount } = layout({ text: text('margin: 4'), capabilities: ['box.padding'] });
    press('Spacing');
    expect(said('Margin')).toBe('4');
    press('Clear Margin');
    expect(doc()).toBe(itemDocument('{ type: text, text: a }'));
    expect(focused()).toBe(button('Spacing'));
    unmount();
  });

  it('is shown while it is set: a padding on an item that has nothing to inset', () => {
    const rect = (padding: string) => itemDocument(`{ type: rect, box: { w: 9${padding} } }`);
    layout({ text: rect(', padding: { left: 4 }') });
    press('Spacing');
    expect(screen.queryByLabelText('Padding: Left')).toBeNull();
    press('Clear Padding');
    expect(doc()).toBe(rect(''));
  });

  it('is shown while it is set: the padding of a card', () => {
    const card = (box: string) =>
      itemDocument(`{ type: repeat_flow, data: { key: rows }, item: { items: []${box} } }`);
    render(<Panel text={card(', box: { padding: 7 }')} path={`${ITEM}.item`} capabilities={[]} />);
    expect(screen.getByRole('complementary', { name: 'Properties' })).toBeTruthy();
    expect(screen.queryByLabelText('Padding (all sides)')).toBeNull();
    expect(said('Padding')).toBe('7');
    press('Clear Padding');
    expect(doc()).toBe(card(''));
    expect(focused()?.tagName).toBe('INPUT');
  });

  it('is shown while it is set: a span of an item in a grid', () => {
    const cell = (box: string) =>
      itemDocument(
        `{ type: container, box: { type: grid, columns: 3 }, items: [ { type: text, text: a${box} } ] }`,
      );
    layout({
      text: cell(', box: { rowSpan: 2 }'),
      path: `${ITEM}.items[0]`,
      capabilities: ['box.grid'],
    });
    press('Clear Cells down');
    expect(doc()).toBe(cell(''));
    expect(focused()).toBe(input('X'));
  });
});

describe('a container', () => {
  const inside = (box: string, items: string) =>
    itemDocument(`{ type: container, box: { ${box} }, items: [${items}] }`);
  const basis = () =>
    screen.queryByRole('checkbox', { name: 'Ignore content width when splitting by ratio' });

  it('has nothing to split from zero while its row is empty', () => {
    const { unmount } = layout({ text: inside('direction: row', '') });
    expect(basis()).toBeNull();
    unmount();
    layout({ text: inside('direction: row', ' { type: text, text: a } ') });
    expect(basis()).toBeTruthy();
  });

  // The controls that share the space of a row, each by the name it has.
  const FLOW = {
    Spacing: () => screen.queryByRole('textbox', { name: 'Spacing' }),
    'Leftover space': () => screen.queryByRole('button', { name: 'Leftover space' }),
    'Align children': () => screen.queryByRole('button', { name: 'Align top' }),
    'Ratio 1': () => screen.queryByRole('textbox', { name: 'Ratio 1' }),
  };
  const offered = () =>
    Object.entries(FLOW).flatMap(([name, control]) => (control() === null ? [] : [name]));

  it.each([
    [
      ['box.flex', 'box.flexGrow'],
      ['Spacing', 'Leftover space', 'Align children', 'Ratio 1'],
    ],
    [['box.flex'], ['Spacing', 'Leftover space', 'Align children']],
    [['box.flexGrow'], ['Ratio 1']],
  ])('offers, on an engine with %j, what it takes', (capabilities, names) => {
    layout({ text: inside('direction: row', ' { type: text, text: a } '), capabilities });
    expect(offered()).toEqual(names);
    expect(screen.queryByText(NO_EFFECT)).toBeNull();
  });

  it('shows the spacing, the alignments and the ratios the engine lacks while they are set', () => {
    const items = (box: string) =>
      ` { type: text, text: a }, { type: rect, box: ${box} }, { type: text, text: b } `;
    layout({
      text: inside(
        'direction: row, gap: 4, justifyContent: end, alignItems: center',
        items('{ flexGrow: 2 }'),
      ),
      capabilities: ['box.flexBasis'],
    });
    expect(offered()).toEqual([]);
    const names = ['Spacing', 'Leftover space', 'Align children', 'Ratio 2'];
    expect(names.map(said)).toEqual(['4', 'end', 'center', '2']);
    press('Clear Spacing');
    expect(focused()).toBe(button('Clear Leftover space'));
    press('Clear Leftover space');
    press('Clear Align children');
    press('Clear Ratio 2');
    expect(doc()).toBe(inside('direction: row', items('{}')));
    expect(focused()).toBe(basis());
  });

  it('gives the focus to a button where no field is left', () => {
    const items = ' { type: text, text: a, box: { w: 9 } } ';
    layout({ text: inside('direction: row, gap: 4', items), capabilities: ['box.flexBasis'] });
    expect(basis()).toHaveProperty('disabled', true);
    press('Clear Spacing');
    expect(focused()).toBe(button('Add slot'));
  });

  it('shows no ratio of the items in a grid, where the engine shares no space by one', () => {
    const items = ' { type: text, text: a, box: { flexGrow: 2 } } ';
    layout({ text: inside('type: grid, gap: 4', items), capabilities: ['box.grid'] });
    expect(said('Spacing')).toBe('4');
    expect(screen.queryByRole('group', { name: 'Ratio 1' })).toBeNull();
    press('Clear Spacing');
    expect(focused()).toBe(input('Columns'));
  });

  it('gives an item in its grid the fields of a set span, and no other row for it', () => {
    layout({
      text: inside('type: grid, columns: 3', ' { type: text, text: a, box: { columnSpan: 2 } } '),
      path: `${ITEM}.items[0]`,
    });
    expect(input('Cells across').value).toBe('2');
    expect(screen.queryByText(NO_EFFECT)).toBeNull();
  });
});

describe('the values without a field', () => {
  it('take no room while there is none', () => {
    const { container } = render(
      <I18nProvider locale="en">
        <NoEffectValues controller={{} as EditorController} values={[]} />
      </I18nProvider>,
    );
    expect(container.innerHTML).toBe('');
  });
});
