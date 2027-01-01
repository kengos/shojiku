// The style of manuscript paper, driven through PropertyPanel over a real editor.
// Its lines run the way its own `writingMode` says, its cells decide the size of
// the text, and its border is the ruling, which the Layout tab edits.

import { itemStyleKeys } from '@shojiku/designer-core';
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
import { rowsBelow } from '../testkit/rowPlaces';
import { PropertyPanel } from './PropertyPanel';

afterEach(restoreCatalog);

const STYLES = `styles:
  title: { fontWeight: bold, fontSize: 18, borderWidth: 3 }
defaults: { style: { fontSize: 12, textAlign: center } }
`;
const DOWN = 'writingMode: vertical_rl, ';

const paper = (style = '', own = '') =>
  `{ type: char_grid, ${own}text: a, grid: { charsPerLine: 5, lines: 2 }${style && `, style: { ${style} }`} }`;
const source = (body: string) => STYLES + flowDocument(body);

function Harness({
  text,
  path = ITEM,
  capabilities,
}: {
  readonly text: string;
  readonly path?: string;
  readonly capabilities?: readonly string[];
}) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <PropertyPanel
        controller={editor}
        path={path}
        capabilities={capabilities}
        fontFamilies={['noto-sans-jp', 'biz-udp-gothic']}
      />
      <button type="button" onClick={editor.undo}>
        undo
      </button>
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

const sections = () =>
  Array.from(document.querySelectorAll('h3 > button'), (button) =>
    Array.from(button.querySelectorAll('span'), (part) => part.textContent),
  );

/** The decoration tab with every section open, and what each said while closed. */
function open(body: string, props: { path?: string; capabilities?: readonly string[] } = {}) {
  render(<Harness text={source(body)} {...props} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
  const toggle = (expanded: boolean) => {
    for (const button of document.querySelectorAll(`h3 button[aria-expanded="${expanded}"]`)) {
      fireEvent.click(button);
    }
  };
  toggle(true);
  const closed = sections();
  toggle(false);
  return closed;
}

const rows = () =>
  Array.from(
    document.querySelectorAll('[data-field-row] [id$="-label"]'),
    (label) => label.textContent,
  );
const doc = () => screen.getByTestId('doc').textContent;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const field = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const select = (name: string) => screen.getByRole<HTMLSelectElement>('combobox', { name });
const options = (name: string) => Array.from(select(name).options, (option) => option.textContent);
const pick = (name: string, value: string) => fireEvent.change(select(name), { target: { value } });

function type(name: string, text: string) {
  fireEvent.change(field(name), { target: { value: text } });
  fireEvent.blur(field(name));
}

const TEXT = ['Font size', 'Font family', 'Weight', 'Style', 'Text alignment', 'Color'];

describe('manuscript paper', () => {
  it('has a row for each key it takes, and the ruling on the Layout tab alone', () => {
    open(paper());
    expect(rows()).toEqual([...TEXT, 'Background', 'Opacity']);
    expect(sections().map(([title]) => title)).toEqual(['Text', 'Fill', 'Opacity', 'Styles']);
    expect(rowsBelow(document)).toEqual(['Font family']);
  });

  it('has a row for a key the engine added, a pick writes it and × removes it', () => {
    addCatalogKey(['Style'], 'textGlow', {
      enum: ['none', 'soft'],
      'x-shojiku-inherited': false,
      'x-shojiku-initial': 'none',
    });
    releaseCatalog(itemShape('char_grid'), 'x-shojiku-style-keys', [
      ...itemStyleKeys('char_grid'),
      'textGlow',
    ]);
    open(paper());
    press('More settings');
    pick('textGlow', 'soft');
    expect(doc()).toBe(source(paper('textGlow: soft')));
    press('Clear textGlow');
    // The heading of the disclosure stays: the row does too.
    expect(document.activeElement).toBe(select('textGlow'));
    expect(options('textGlow')[0]).toBe('none (not set)');
  });

  it('goes by its own direction, not by a style that names one', () => {
    open(paper('', DOWN));
    expect(rows()).toEqual([...TEXT, 'Horizontal in vertical', 'Background', 'Opacity']);
    expect(options('Horizontal in vertical')).toEqual([
      'Off (not set)',
      'Off',
      'Up to 2 digits',
      'Up to 3 digits',
      'Up to 4 digits',
    ]);
  });

  it('has no row for vertical text where only the container around it is vertical', () => {
    open(`{ type: container, style: { writingMode: vertical_rl }, items: [ ${paper()} ] }`, {
      path: `${ITEM}.items[0]`,
    });
    expect(rows()).toEqual([...TEXT, 'Background', 'Opacity']);
    expect(options('Text alignment')).toEqual(['Left (not set)', 'Left', 'Center', 'Right']);
  });

  it('names an alignment by where the text starts in a vertical line, closed too', () => {
    const closed = open(paper('textAlign: right', DOWN));
    expect(closed[0]).toEqual(['Text', 'Bottom']);
    expect(options('Text alignment')).toEqual(['Top (not set)', 'Top', 'Middle', 'Bottom']);
    press('Clear Text alignment');
    expect(doc()).toBe(source(paper('', DOWN)));
    expect(document.activeElement).toBe(select('Text alignment'));
  });

  it('shows no size where its cells decide it, and ▲▼ have nowhere to start', () => {
    open(paper());
    expect(field('Font size').placeholder).toBe('');
    expect(button('Increase Font size').disabled).toBe(true);
    expect(button('Decrease Font size').disabled).toBe(true);
    type('Font size', '9');
    press('Increase Font size');
    expect(doc()).toBe(source(paper('fontSize: 10')));
    press('undo');
    press('Clear Font size');
    expect(doc()).toBe(source(paper()));
  });

  it('starts ▲▼ from the size a named style gives, and names the style', () => {
    open(paper('', 'styleNames: [ title ], '));
    expect(field('Font size').placeholder).toBe('18');
    expect(screen.getAllByText('From style "title"').length).toBeGreaterThan(0);
    press('Decrease Font size');
    expect(doc()).toContain('style: { fontSize: 17 }');
  });

  it('refuses a size the engine cannot draw', () => {
    open(paper());
    for (const typed of ['abc', '0', '-1', '1001']) {
      type('Font size', typed);
      expect(field('Font size').value).toBe('');
    }
    expect(doc()).toBe(source(paper()));
  });

  it('says closed what is set, the ruling aside', () => {
    const set = 'fontSize: 9, borderWidth: 2, backgroundColor: "#ffffff", opacity: 0.5';
    const closed = open(paper(set, 'styleNames: [ title ], '));
    expect(closed.slice(0, 3)).toEqual([
      ['Text', '9pt'],
      ['Fill', 'Fill #ffffff'],
      ['Opacity', '50%'],
    ]);
    expect(rows()).toEqual([...TEXT, 'Background', 'Opacity']);
  });

  it.each([
    ['borderStyle: dashed', 'Border type Dashed'],
    ['borderRadius: 4, borderStyle: dashed', 'Border type Dashed · Corner radius 4pt'],
  ])('says closed that %s is set, which it does not take', (set, said) => {
    expect(open(paper(set))[1]).toEqual(['Fill', said]);
    press('Clear Border type');
    expect(doc()).not.toContain('borderStyle');
  });

  it('shows a key it does not take, and × removes the key and the row', () => {
    open(paper('letterSpacing: 2'));
    const row = screen.getByRole('group', {
      name: 'Letter spacing',
      description: 'This setting has no effect here.',
    });
    expect(within(row).getByText('2pt')).toBeTruthy();
    press('Clear Letter spacing');
    expect(doc()).toBe(source(paper()));
    expect(rows()).toEqual([...TEXT, 'Background', 'Opacity']);
  });

  it('says of a value it cannot show that it cannot, open and closed', () => {
    const closed = open(paper('fontSize: -5, opacity: 4'));
    const said = "This setting has a value that can't be shown or changed here.";
    expect([closed[0][1], closed[2][1]]).toEqual([said, said]);
    press('Clear Font size');
    press('Clear Opacity');
    expect(doc()).toBe(source(paper()));
  });

  it('takes a key with nothing after it for one that is not there', () => {
    const closed = open(paper('fontSize: ~, backgroundColor: ~, opacity: ~'));
    expect(closed.slice(0, 3).map(([, said]) => said)).toEqual(Array(3).fill('Not set'));
  });

  it('has no row for what an engine does not list', () => {
    open(paper(), { capabilities: ['char_grid'] });
    expect(rows()).toEqual(['Font size', 'Font family', 'Color']);
    expect(sections().map(([title]) => title)).toEqual(['Text', 'Styles']);
  });

  it('explains its text, where its fill goes and what fades', () => {
    open(paper());
    press('About Text');
    expect(screen.getByText(/Leave the size blank to match the cell size/)).toBeTruthy();
    press('About Fill');
    expect(screen.getByText(/set in Manuscript grid on the Layout tab/)).toBeTruthy();
    expect(button('About Opacity')).toBeTruthy();
  });
});
