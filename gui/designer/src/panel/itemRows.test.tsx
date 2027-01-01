// The settings of a repeat, of the cards, of manuscript paper and of a ruby that
// are rows of the key catalog, driven through PropertyPanel over a REAL editor:
// what each shows, the bytes an edit leaves, and what a value the row cannot edit
// looks like.

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { itemKey, releaseCatalog, restoreCatalog, stateInCatalog } from '../testkit/catalogRelease';
import { flowDocument, ITEM } from '../testkit/entryTable/entry';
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

const UNSHOWN = "This setting has a value that can't be shown or changed here.";

const doc = () => screen.getByTestId('doc').textContent;
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const press = (name: string) => fireEvent.click(button(name));
const input = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const type = (name: string, value: string) => fireEvent.blur(input(name), { target: { value } });

describe('the space between cards', () => {
  const NAME = 'Space between cards';
  const cards = (rest = '') =>
    flowDocument(`{ type: repeat_flow, data: { key: rows }, item: { items: [] }${rest} }`);
  const open = (rest = '') => render(<Panel text={cards(rest)} />);

  it('shows and starts from the engine value, and × goes back to it', () => {
    open();
    expect(input(NAME).placeholder).toBe('0');
    expect(button(`Decrease ${NAME}`).disabled).toBe(true);
    press(`Increase ${NAME}`);
    expect(doc()).toBe(cards(', gap: 1'));
    press(`Clear ${NAME}`);
    expect(doc()).toBe(cards());
    expect(document.activeElement).toBe(input(NAME));
    press('undo');
    expect(doc()).toBe(cards(', gap: 1'));
  });

  it('keeps every digit when stepped, and one undo takes the step back', () => {
    open(', gap: 4.0625');
    press(`Increase ${NAME}`);
    expect(doc()).toBe(cards(', gap: 5.0625'));
    press('undo');
    expect(doc()).toBe(cards(', gap: 4.0625'));
  });

  it('writes a length or a share of the height, and nothing for a word or a minus', () => {
    open(', gap: 8');
    for (const [typed, written] of [
      ['12', '12'],
      ['4mm', '4mm'],
      ['5%', '5%'],
      ['1000000', '1000000'],
    ]) {
      type(NAME, typed);
      expect(doc()).toBe(cards(`, gap: ${written}`));
    }
    for (const typed of ['wide', '-3', '-5%', '1000001']) {
      type(NAME, typed);
      expect(doc(), typed).toBe(cards(', gap: 1000000'));
      expect(input(NAME).value).toBe('1000000');
    }
    type(NAME, '');
    expect(doc()).toBe(cards());
  });

  it('is not stepped below 0, nor from a share of the height', () => {
    const { unmount } = open(', gap: 0.5');
    expect(button(`Decrease ${NAME}`).disabled).toBe(true);
    unmount();
    open(', gap: 5%');
    expect(button(`Increase ${NAME}`).disabled).toBe(true);
  });

  it('says so of a value it cannot show, and × removes it', () => {
    open(', gap: [ 8 ]');
    expect(screen.getByText(UNSHOWN)).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: NAME })).toBeNull();
    press(`Clear ${NAME}`);
    expect(doc()).toBe(cards());
  });

  it('follows the engine to another value of its own', () => {
    releaseCatalog(itemKey('repeat_flow', 'gap'), 'x-shojiku-initial', 7);
    open();
    expect(input(NAME).placeholder).toBe('7');
    press(`Increase ${NAME}`);
    expect(doc()).toBe(cards(', gap: 8'));
  });

  it('is left out where the engine does not have it, and can be removed where it is set', () => {
    stateInCatalog(itemKey('repeat_flow', 'gap'), 'x-shojiku-capability', 'repeat_flow.gap');
    const { unmount } = render(<Panel text={cards()} capabilities={['repeat_flow']} />);
    expect(screen.queryByText(NAME)).toBeNull();
    unmount();
    render(<Panel text={cards(', gap: 8')} capabilities={['repeat_flow']} />);
    expect(screen.getByRole('group', { name: NAME }).textContent).toBe('8pt');
    press(`Clear ${NAME}`);
    expect(doc()).toBe(cards());
    expect(document.activeElement).toBe(screen.getByLabelText('Data key'));
  });
});

describe('where a repeat starts and its cut marks', () => {
  const START = 'Where the grid starts';
  const MARKS = 'Cut marks';
  const repeat = (rest = '') =>
    flowDocument(`{ type: repeat, data: { key: rows }, cell: { items: [] }${rest} }`);
  const open = (rest = '', capabilities?: readonly string[]) => {
    render(<Panel text={repeat(rest)} capabilities={capabilities} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Layout' }));
  };
  const start = () => screen.getByRole<HTMLSelectElement>('combobox', { name: START });
  const marks = () => screen.getByRole<HTMLInputElement>('checkbox', { name: MARKS });
  const options = (select: HTMLSelectElement) =>
    Array.from(select.options).map((option) => option.textContent);

  it('names the start of the engine while unset, and writes the one picked', () => {
    open();
    expect(options(start())).toEqual([
      'On a new page (not set)',
      'Right after the content above',
      'On a new page',
    ]);
    fireEvent.change(start(), { target: { value: 'auto' } });
    expect(doc()).toBe(repeat(', breakBefore: auto'));
    // The engine's own is written too, and × is what takes the key away.
    fireEvent.change(start(), { target: { value: 'page' } });
    expect(doc()).toBe(repeat(', breakBefore: page'));
    press(`Clear ${START}`);
    expect(doc()).toBe(repeat());
    expect(document.activeElement).toBe(start());
  });

  it('draws cut marks, and removes the key when it no longer does', () => {
    open();
    expect(marks().checked).toBe(false);
    fireEvent.click(marks());
    expect(doc()).toBe(repeat(', cutMarks: true'));
    fireEvent.click(marks());
    expect(doc()).toBe(repeat());
  });

  it('says when the grid starts on a new page all the same', () => {
    open();
    press(`About ${START}`);
    expect(screen.getByText(/only where a whole row of the grid fits/)).toBeTruthy();
    expect(screen.getByText(/A grid of one row is as tall as the page area/)).toBeTruthy();
  });

  it('says what cut marks are', () => {
    open();
    press(`About ${MARKS}`);
    expect(screen.getByText(/show where to cut the printed sheet/)).toBeTruthy();
  });

  it('stands under the grid and above the note on it', () => {
    open();
    const order = screen.getByRole('radio', { name: 'Fill down' });
    const note = screen.getByText(/One cell per data row/);
    expect(order.compareDocumentPosition(start())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(marks().compareDocumentPosition(note)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('says so of values it cannot show, and × removes them', () => {
    open(', breakBefore: [ page ], cutMarks: "yes"');
    expect(screen.getAllByText(UNSHOWN)).toHaveLength(2);
    press(`Clear ${START}`);
    press(`Clear ${MARKS}`);
    expect(doc()).toBe(repeat());
  });

  it('leaves out what the engine does not have', () => {
    open('', ['repeat', 'repeat.breakBefore']);
    expect(start()).toBeTruthy();
    expect(screen.queryByText(MARKS)).toBeNull();
    // The grid itself is read by any engine with a repeat.
    expect(input('Columns')).toBeTruthy();
  });

  it('shows what the engine does not have where it is set, and gives the focus to the grid', () => {
    open(', breakBefore: auto, cutMarks: true', ['repeat']);
    expect(screen.getByRole('group', { name: START }).textContent).toBe(
      'Right after the content above',
    );
    expect(screen.getByRole('group', { name: MARKS }).textContent).toBe('On');
    press(`Clear ${START}`);
    expect(document.activeElement).toBe(button(`Clear ${MARKS}`));
    press(`Clear ${MARKS}`);
    expect(doc()).toBe(repeat());
    expect(document.activeElement).toBe(input('Columns'));
  });
});

/** A document of one manuscript paper, with `rest` written after its grid. */
const paper = (rest = '') =>
  flowDocument(`{ type: char_grid, text: a, grid: { charsPerLine: 9, lines: 9 }${rest} }`);

const openPaper = (rest = '', tab = 'Layout') => {
  render(<Panel text={paper(rest)} />);
  fireEvent.click(screen.getByRole('tab', { name: tab }));
};
const select = (name: string) => screen.getByRole<HTMLSelectElement>('combobox', { name });
const optionsOf = (name: string) =>
  Array.from(select(name).options).map((option) => option.textContent);

describe('the writing direction and the line-break rules of manuscript paper', () => {
  it.each([
    [
      'Writing direction',
      'writingMode',
      ['Horizontal (not set)', 'Horizontal', 'Vertical'],
      ['vertical_rl', 'horizontal_tb'],
    ],
    [
      'Line-break rules',
      'kinsoku',
      ['School standard (not set)', 'School standard', 'None'],
      ['none', 'school'],
    ],
  ] as const)('names the engine %s while unset, and writes the one picked', (...row) => {
    const [name, key, words, [other, own]] = row;
    openPaper();
    expect(optionsOf(name)).toEqual(words);
    fireEvent.change(select(name), { target: { value: other } });
    expect(doc()).toBe(paper(`, ${key}: ${other}`));
    fireEvent.change(select(name), { target: { value: own } });
    expect(doc()).toBe(paper(`, ${key}: ${own}`));
    press(`Clear ${name}`);
    expect(doc()).toBe(paper());
    expect(document.activeElement).toBe(select(name));
  });

  it('says what the line-break rules do', () => {
    openPaper();
    press('Characters that may not open a line');
    expect(screen.getByText(/pulling the character back onto the line before it/)).toBeTruthy();
  });

  it('shows a rule the engine does not know as it is spelled', () => {
    openPaper(', kinsoku: lenient');
    expect(optionsOf('Line-break rules')).toContain('lenient');
    expect(select('Line-break rules').value).toBe('lenient');
  });

  it.each([
    ['Writing direction', 'writingMode', 'vertical_rl', 'Vertical'],
    ['Line-break rules', 'kinsoku', 'none', 'None'],
  ] as const)('leaves out %s where the engine does not have it, unless it is set', (...row) => {
    const [name, key, value, said] = row;
    stateInCatalog(itemKey('char_grid', key), 'x-shojiku-capability', `char_grid.${key}`);
    const open = (rest: string) => {
      const drawn = render(<Panel text={paper(rest)} capabilities={['char_grid']} />);
      fireEvent.click(screen.getByRole('tab', { name: 'Layout' }));
      return drawn;
    };
    const { unmount } = open('');
    expect(screen.queryByText(name)).toBeNull();
    unmount();
    open(`, ${key}: ${value}`);
    expect(screen.getByRole('group', { name }).textContent).toBe(said);
    press(`Clear ${name}`);
    expect(doc()).toBe(paper());
    // Its row went away, and the paper's own fields stay.
    expect(document.activeElement).toBe(input('Cells per line'));
  });

  it('keeps each where it was: the direction above the ruling, the size of a ruby and the rules under it', () => {
    openPaper();
    const ruling = screen.getByLabelText('Ruling width');
    const gap = input('Cell gap');
    const [direction, rules] = [select('Writing direction'), select('Line-break rules')];
    expect(gap.compareDocumentPosition(direction)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(direction.compareDocumentPosition(ruling)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    const size = input('Ruby size');
    expect(ruling.compareDocumentPosition(size)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(size.compareDocumentPosition(rules)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});

describe('the ruby notation of manuscript paper', () => {
  const NAME = 'Ruby notation';

  it('is not set at first, is written once picked, and × removes it', () => {
    openPaper('', 'Content');
    expect(optionsOf(NAME)).toEqual(['Not set', 'Read Aozora Bunko marks']);
    fireEvent.change(select(NAME), { target: { value: 'aozora' } });
    expect(doc()).toBe(paper(', markup: aozora'));
    press(`Clear ${NAME}`);
    expect(doc()).toBe(paper());
    expect(document.activeElement).toBe(select(NAME));
  });

  it('says what it does to the data that is filled in', () => {
    openPaper('', 'Content');
    press(`About ${NAME}`);
    expect(screen.getByText(/in the data that is filled in too/)).toBeTruthy();
  });

  it('stands under the content', () => {
    openPaper('', 'Content');
    const content = screen.getByRole('combobox', { name: 'Content source' });
    expect(content.compareDocumentPosition(select(NAME))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('is left out where the engine does not have it, and can be removed where it is set', () => {
    const { unmount } = render(<Panel text={paper()} capabilities={['char_grid']} />);
    expect(screen.queryByText(NAME)).toBeNull();
    unmount();
    render(<Panel text={paper(', markup: aozora')} capabilities={['char_grid']} />);
    expect(screen.getByRole('group', { name: NAME }).textContent).toBe('Read Aozora Bunko marks');
    press(`Clear ${NAME}`);
    expect(doc()).toBe(paper());
    expect(document.activeElement).toBe(select('Content source'));
  });

  it('is no key of a text', () => {
    render(<Panel text={flowDocument('{ type: text, text: a }')} />);
    expect(screen.queryByText(NAME)).toBeNull();
  });
});

/** A document of one text with one reading, with `rest` written after it. */
const ruby = (rest = '') =>
  flowDocument(`{ type: text, text: a, ruby: [ { base: a, text: b } ]${rest} }`);

describe.each([
  ['a text', ruby, 'Content', /Auto is half the size of the text\./],
  ['manuscript paper', paper, 'Layout', /Auto is 0\.4 of a cell\./],
] as const)('the size of the ruby of %s', (_, item, tab, auto) => {
  const NAME = 'Ruby size';
  const open = (rest = '') => {
    render(<Panel text={item(rest)} />);
    fireEvent.click(screen.getByRole('tab', { name: tab }));
  };
  const steps = () => [button(`Increase ${NAME}`).disabled, button(`Decrease ${NAME}`).disabled];

  it('is auto while unset, takes 6.5, and goes back to auto with ×', () => {
    open();
    expect(input(NAME).placeholder).toBe('auto');
    type(NAME, '6.5');
    expect(doc()).toBe(item(', rubySize: 6.5'));
    press(`Clear ${NAME}`);
    expect(doc()).toBe(item());
    expect(document.activeElement).toBe(input(NAME));
  });

  it('is not stepped while it is auto, for there is no size to start from', () => {
    open();
    expect(steps()).toEqual([true, true]);
  });

  it('steps by half a point, and never to 0', () => {
    open(', rubySize: 1');
    press(`Increase ${NAME}`);
    expect(doc()).toBe(item(', rubySize: 1.5'));
    press(`Decrease ${NAME}`);
    press(`Decrease ${NAME}`);
    expect(doc()).toBe(item(', rubySize: 0.5'));
    expect(steps()).toEqual([false, true]);
  });

  it('takes a unit or a percentage, and no 0, no minus and no word', () => {
    open(', rubySize: 6');
    for (const typed of ['2mm', '0.5em', '50%', '1000000']) {
      type(NAME, typed);
      expect(doc()).toBe(item(`, rubySize: ${typed}`));
    }
    for (const typed of ['0', '-1', '0%', 'abc', '1000001']) {
      type(NAME, typed);
      expect(doc(), typed).toBe(item(', rubySize: 1000000'));
      expect(input(NAME).value).toBe('1000000');
    }
    type(NAME, '');
    expect(doc()).toBe(item());
  });

  it('says what auto is, and what a percentage is a share of', () => {
    open();
    press('The reading printed beside a kanji');
    const help = screen.getByText(auto);
    expect(help.textContent).toContain('of the width of the area around the item');
  });

  it('says so of a size it cannot show, and × removes it', () => {
    open(', rubySize: { pt: 6 }');
    expect(screen.getByText(UNSHOWN)).toBeTruthy();
    press(`Clear ${NAME}`);
    expect(doc()).toBe(item());
  });

  it('counts a `~` as unset', () => {
    open(', rubySize: ~');
    expect(input(NAME).placeholder).toBe('auto');
    expect(screen.queryByRole('button', { name: `Clear ${NAME}` })).toBeNull();
  });
});

it('says that the ruby size of manuscript paper waits for its ruby notation', () => {
  openPaper();
  press('The reading printed beside a kanji');
  // The two names are those the panel shows.
  const [, notation, tab] = /only while “(.+)” on the (.+) tab is set/.exec(
    screen.getByText(/Auto is 0\.4 of a cell\./).textContent as string,
  ) as RegExpExecArray;
  fireEvent.click(screen.getByRole('tab', { name: tab }));
  expect(select(notation)).toBeTruthy();
});

describe('the ruby of a text in an engine without it', () => {
  it('is left out where it is not set', () => {
    render(<Panel text={flowDocument('{ type: text, text: a }')} capabilities={[]} />);
    expect(screen.queryByText('Ruby size')).toBeNull();
    expect(screen.queryByText('Ruby (furigana)')).toBeNull();
  });

  it('has its size shown and removed, and gives the focus to the content', () => {
    render(<Panel text={ruby(', rubySize: 6')} capabilities={[]} />);
    expect(screen.queryByText('Ruby (furigana)')).toBeNull();
    expect(screen.getByRole('group', { name: 'Ruby size' }).textContent).toBe('6pt');
    press('Clear Ruby size');
    expect(doc()).toBe(ruby());
    expect(document.activeElement).toBe(select('Content source'));
  });
});

it('puts the size of a ruby under the readings', () => {
  render(<Panel text={ruby()} />);
  const add = button('Add reading');
  expect(add.compareDocumentPosition(input('Ruby size'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
});
