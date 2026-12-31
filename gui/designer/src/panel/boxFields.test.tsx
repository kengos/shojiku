// The fields of a box made by hand: its place and size, wherever the panel shows
// them. Driven through PropertyPanel over a REAL editor: what an entry leaves in the
// document, what is refused, and the range and units they follow.

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { releaseCatalog, restoreCatalog, shapeKey } from '../testkit/catalogRelease';
import { ITEM, itemDocument } from '../testkit/entryTable/entry';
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
