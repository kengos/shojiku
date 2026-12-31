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
    expect(screen.getByRole('group', { name: NAME }).textContent).toBe('8');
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
    expect(screen.getByRole('group', { name: START }).textContent).toBe('auto');
    expect(screen.getByRole('group', { name: MARKS }).textContent).toBe('On');
    press(`Clear ${START}`);
    expect(document.activeElement).toBe(button(`Clear ${MARKS}`));
    press(`Clear ${MARKS}`);
    expect(doc()).toBe(repeat());
    expect(document.activeElement).toBe(input('Columns'));
  });
});
