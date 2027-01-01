// The rows of a table's settings, driven through PropertyPanel over a REAL
// editor: what each shows, the bytes an edit leaves, and what a value the row
// cannot edit looks like.

import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { itemKey, releaseCatalog, restoreCatalog } from '../testkit/catalogRelease';
import { flowDocument, ITEM } from '../testkit/entryTable/entry';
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
      <PropertyPanel controller={editor} path={path} capabilities={capabilities} />
      <button type="button" onClick={editor.undo}>
        undo
      </button>
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

/** A document of one table, with `rest` written after its columns. */
const table = (rest = '') =>
  flowDocument(`{ type: table, data: { key: rows }, columns: [ { label: A } ]${rest} }`);

const doc = () => screen.getByTestId('doc').textContent;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('the minimum height of a table whose rows are fixed', () => {
  const NOTE =
    'Fixed rows do not use this. A header row whose height is auto is still at least this high.';
  const rows = (row: string, path?: string) => {
    render(<Panel text={table(`, row: ${row}`)} path={path} />);
    press('Rows and cells');
  };
  const fixed = () => fireEvent.click(screen.getByRole('radio', { name: 'Fixed' }));
  const minimum = () => screen.getByRole('group', { name: 'Minimum height' });

  it('stays when the rows are fixed, and is shown with a button that removes it', () => {
    rows('{ minHeight: 40 }');
    fixed();
    expect(doc()).toBe(table(', row: { minHeight: 40, height: 40 }'));
    expect(minimum().textContent).toBe('40pt');
    expect(screen.getByText(NOTE)).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Minimum height' })).toBeNull();
    press('Clear Minimum height');
    expect(doc()).toBe(table(', row: { height: 40 }'));
    expect(screen.queryByText('Minimum height')).toBeNull();
    // The next field takes the focus, not the page.
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Header row height' }));
    press('undo');
    press('undo');
    expect(doc()).toBe(table(', row: { minHeight: 40 }'));
  });

  it('can be edited again once the rows are auto', () => {
    rows('{ minHeight: 40, height: 20 }');
    fireEvent.click(screen.getByRole('radio', { name: 'Auto' }));
    expect(doc()).toBe(table(', row: { minHeight: 40 }'));
    const field = screen.getByRole('textbox', { name: 'Minimum height' }) as HTMLInputElement;
    expect(field.value).toBe('40');
    expect(screen.queryByText(NOTE)).toBeNull();
  });

  it('is edited, and becomes the fixed height, where the height is written as `~`', () => {
    rows('{ height: ~, minHeight: 40 }');
    expect((screen.getByRole('radio', { name: 'Auto' }) as HTMLInputElement).checked).toBe(true);
    const field = screen.getByRole('textbox', { name: 'Minimum height' }) as HTMLInputElement;
    expect(field.value).toBe('40');
    fixed();
    expect(doc()).toBe(table(', row: { height: 40, minHeight: 40 }'));
    press('undo');
    expect(doc()).toBe(table(', row: { height: ~, minHeight: 40 }'));
  });

  it('is shown under the fixed height, and says so where it cannot be read', () => {
    rows('{ minHeight: [ 40 ], height: 20 }');
    expect(minimum().textContent).toBe(
      "This setting has a value that can't be shown or changed here.",
    );
    const height = screen.getByRole('textbox', { name: 'Row height' });
    const header = screen.getByRole('textbox', { name: 'Header row height' });
    expect(height.compareDocumentPosition(minimum())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(minimum().compareDocumentPosition(header)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it.each(['{ height: 20 }', '{ height: 20, minHeight: ~ }'])('has no row in %s', (row) => {
    rows(row);
    expect(screen.queryByText('Minimum height')).toBeNull();
  });
});

describe('the cell padding of a table', () => {
  const padding = (rest = '') => {
    render(<Panel text={table(rest)} />);
    press('Rows and cells');
  };
  const field = () => screen.getByRole('textbox', { name: 'Cell padding' }) as HTMLInputElement;
  const type = (value: string) => {
    fireEvent.change(field(), { target: { value } });
    fireEvent.blur(field());
  };

  it('keeps every digit when stepped, and one undo takes the step back', () => {
    padding(', cellPadding: 4.0625');
    press('Increase Cell padding');
    expect(doc()).toBe(table(', cellPadding: 5.0625'));
    press('undo');
    expect(doc()).toBe(table(', cellPadding: 4.0625'));
  });

  it('shows and starts from the engine value, and × goes back to it', () => {
    padding();
    expect(field().placeholder).toBe('4');
    expect(screen.queryByRole('button', { name: 'Clear Cell padding' })).toBeNull();
    press('Decrease Cell padding');
    expect(doc()).toBe(table(', cellPadding: 3'));
    press('Clear Cell padding');
    expect(doc()).toBe(table());
    expect(document.activeElement).toBe(field());
  });

  it('writes a number of points, and nothing for a unit, a word or a minus', () => {
    padding(', cellPadding: 6');
    for (const refused of ['2mm', 'abc', '-1']) {
      type(refused);
      expect(doc()).toBe(table(', cellPadding: 6'));
      expect(field().value).toBe('6');
    }
    type('20000');
    expect(doc()).toBe(table(', cellPadding: 20000'));
    type('');
    expect(doc()).toBe(table());
  });

  it.each(['4mm', '-1', '[ 4 ]'])(
    'says that %s cannot be changed here, and removes it',
    (value) => {
      padding(`, cellPadding: ${value}`);
      expect(screen.queryByRole('textbox', { name: 'Cell padding' })).toBeNull();
      expect(screen.getByText(/can't be shown or changed here/)).toBeTruthy();
      press('Clear Cell padding');
      expect(doc()).toBe(table());
      expect(document.activeElement).toBe(field());
    },
  );

  it('follows the engine to another value of its own', () => {
    releaseCatalog(itemKey('table', 'cellPadding'), 'x-shojiku-initial', 7);
    padding();
    expect(field().placeholder).toBe('7');
    press('Increase Cell padding');
    expect(doc()).toBe(table(', cellPadding: 8'));
  });

  it('stands under the heights', () => {
    padding(', cellPadding: ~');
    const header = screen.getByRole('textbox', { name: 'Header row height' });
    expect(header.compareDocumentPosition(field())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});

describe('what a table does at the end of a page', () => {
  const SWITCHES = ['Continue on next page', 'Repeat header row', 'Do not split'];
  const NESTED = `${ITEM}.items[0]`;
  const nested = (rest = '') =>
    flowDocument(
      `{ type: container, items: [ { type: table, data: { key: rows }, columns: [ { label: A } ]${rest} } ] }`,
    );
  const open = (props: PanelProps) => {
    render(<Panel {...props} />);
    press('When the table crosses a page');
    const section = screen
      .getByRole('button', { name: 'When the table crosses a page' })
      .closest('section') as HTMLElement;
    return within(section);
  };
  const box = (name: string) => screen.getByRole('checkbox', { name }) as HTMLInputElement;

  it('has a switch for each setting, at the state of the engine', () => {
    const section = open({ text: table() });
    expect(section.getAllByRole('checkbox')).toEqual(SWITCHES.map(box));
    expect(SWITCHES.map((name) => box(name).checked)).toEqual([true, true, false]);
    expect(section.queryByText(/drawn as one block/)).toBeNull();
  });

  it.each([
    ['Continue on next page', 'autoPageBreak: false'],
    ['Repeat header row', 'repeatHeader: false'],
    ['Do not split', 'keepTogether: true'],
  ])('writes the other state of "%s", and removes it with its own', (name, written) => {
    open({ text: table() });
    fireEvent.click(box(name));
    expect(doc()).toBe(table(`, ${written}`));
    fireEvent.click(box(name));
    expect(doc()).toBe(table());
    press('undo');
    press(`Clear ${name}`);
    expect(doc()).toBe(table());
    expect(document.activeElement).toBe(box(name));
  });

  it('follows the engine to another state of its own', () => {
    releaseCatalog(itemKey('table', 'repeatHeader'), 'x-shojiku-initial', false);
    open({ text: table() });
    expect(box('Repeat header row').checked).toBe(false);
    fireEvent.click(box('Repeat header row'));
    expect(doc()).toBe(table(', repeatHeader: true'));
  });

  it('still offers the header row where the rows do not continue', () => {
    const section = open({ text: table(', autoPageBreak: false') });
    expect(section.getAllByRole('checkbox')).toEqual(SWITCHES.map(box));
  });

  it('says of a value that is no switch that it cannot be changed here', () => {
    const section = open({ text: table(', keepTogether: "yes"') });
    expect(section.queryByRole('checkbox', { name: 'Do not split' })).toBeNull();
    expect(section.getByText(/can't be shown or changed here/)).toBeTruthy();
    press('Clear Do not split');
    expect(doc()).toBe(table());
    expect(document.activeElement).toBe(box('Do not split'));
  });

  it('only says so on a table drawn as one block that sets none', () => {
    const section = open({ text: nested(', keepTogether: ~'), path: NESTED });
    expect(section.getByText(/drawn as one block/)).toBeTruthy();
    expect(section.queryAllByRole('group')).toEqual([]);
    expect(section.queryByRole('checkbox')).toBeNull();
  });

  it('shows what a table drawn as one block sets, and removes it', () => {
    const section = open({
      text: nested(', repeatHeader: false, keepTogether: true'),
      path: NESTED,
    });
    expect(section.getByText(/drawn as one block/)).toBeTruthy();
    expect(section.queryByRole('checkbox')).toBeNull();
    const values = section.getAllByRole('group').map((row) => row.textContent);
    expect(values).toEqual(['Off', 'On']);
    expect(section.getAllByText('This setting has no effect here.')).toHaveLength(2);
    press('Clear Repeat header row');
    expect(doc()).toBe(nested(', keepTogether: true'));
    press('Clear Do not split');
    expect(doc()).toBe(nested());
    // The heading of the section, once its last row went away.
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'When the table crosses a page' }),
    );
  });

  it('shows a setting the engine does not have, and leaves it out where unset', () => {
    const capabilities = ['table.row.height'];
    const section = open({ text: table(', keepTogether: true'), capabilities });
    expect(section.getAllByRole('checkbox')).toHaveLength(2);
    expect(section.getByRole('group', { name: 'Do not split' }).textContent).toBe('On');
    press('Clear Do not split');
    expect(doc()).toBe(table());
    expect(section.queryByText('Do not split')).toBeNull();
  });

  it.each([
    ['Continue on next page', /Rows that do not fit continue on the next page/],
    ['Repeat header row', /The header row is drawn again on each next page/],
    ['Do not split', /starts on a new page instead/],
  ])('says in the help of the section what "%s" does', (name, words) => {
    open({ text: table() });
    press('About When the table crosses a page');
    const line = screen
      .getByText(words)
      .textContent?.split('\n')
      .find((text) => words.test(text));
    expect(line?.startsWith(`${name}: `)).toBe(true);
  });
});

describe('what a table does with blanks', () => {
  const open = (rest = '', capabilities?: readonly string[]) => {
    render(<Panel text={table(rest)} capabilities={capabilities} />);
    press('Blanks');
  };
  const choice = () => screen.getByRole('combobox', { name: 'When there are 0 rows' });
  const merge = () => screen.getByRole('checkbox', { name: 'Merge empty cells' });
  const options = () => within(choice()).getAllByRole('option') as HTMLOptionElement[];

  it('names the engine choice while unset, and writes it where it is picked', () => {
    open();
    expect(options().map((option) => option.textContent)).toEqual([
      'Hide the table (not set)',
      'Hide the table',
      'Show the header row only',
    ]);
    fireEvent.change(choice(), { target: { value: 'reserve' } });
    expect(doc()).toBe(table(', emptyBehavior: reserve'));
    fireEvent.change(choice(), { target: { value: 'collapse' } });
    expect(doc()).toBe(table(', emptyBehavior: collapse'));
    press('Clear When there are 0 rows');
    expect(doc()).toBe(table());
    expect(document.activeElement).toBe(choice());
  });

  it('shows a choice the engine does not know as it is spelled', () => {
    open(', emptyBehavior: hide');
    expect((choice() as HTMLSelectElement).value).toBe('hide');
  });

  it('merges empty cells, and removes the key when it no longer does', () => {
    open();
    fireEvent.click(merge());
    expect(doc()).toBe(table(', mergeEmptyCells: true'));
    fireEvent.click(merge());
    expect(doc()).toBe(table());
  });

  it('shows a merge the engine does not have, and gives the focus to the section', () => {
    open(', mergeEmptyCells: true', ['table.row.height']);
    expect(screen.queryByRole('checkbox', { name: 'Merge empty cells' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Merge empty cells' }).textContent).toBe('On');
    press('Clear Merge empty cells');
    expect(doc()).toBe(table());
    expect(screen.queryByText('Merge empty cells')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Blanks' }));
  });
});

describe('the header row left off the page', () => {
  const NAME = 'Hide header row';
  const open = (rest = '', capabilities?: readonly string[]) => {
    render(<Panel text={table(rest)} capabilities={capabilities} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
  };
  const box = () => screen.getByRole('checkbox', { name: NAME }) as HTMLInputElement;

  it('is written under the header, and leaves with the header when it is shown again', () => {
    open();
    fireEvent.click(box());
    expect(doc()).toBe(table(', header: { visuallyHidden: true }'));
    fireEvent.click(box());
    expect(doc()).toBe(table());
  });

  it('is written into a header that is `~`', () => {
    open(', header: ~');
    fireEvent.click(box());
    expect(doc()).toBe(table(', header: { visuallyHidden: true }'));
  });

  it('keeps the other settings of the header when it is cleared', () => {
    open(', header: { height: 30, visuallyHidden: true }');
    press(`Clear ${NAME}`);
    expect(doc()).toBe(table(', header: { height: 30 }'));
    expect(document.activeElement).toBe(box());
  });

  it('has no row where the header is no map, which could not be written', () => {
    open(', header: 5');
    expect(screen.queryByText(NAME)).toBeNull();
  });

  it('is shown with its value where the engine does not have it', () => {
    open(', header: { visuallyHidden: true }', ['table.style']);
    expect(screen.getByRole('group', { name: NAME }).textContent).toBe('On');
    press(`Clear ${NAME}`);
    expect(doc()).toBe(table());
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Table style' }));
  });

  it('stands on the Style tab only', () => {
    render(<Panel text={table(', header: { visuallyHidden: true }')} />);
    press('Rows and cells');
    expect(screen.queryByText(NAME)).toBeNull();
    expect(screen.queryByRole('button', { name: /^More settings/ })).toBeNull();
  });
});

describe('a closed section of a table', () => {
  const NESTED = `${ITEM}.items[0]`;
  const UNSHOWN = "This setting has a value that can't be shown or changed here.";
  const nested = (rest: string) =>
    flowDocument(
      `{ type: container, items: [ { type: table, data: { key: rows }, columns: [ { label: A } ]${rest} } ] }`,
    );
  /** What the section says closed, and what its row `label` does once it is open. */
  const both = (props: PanelProps, title: string, label: string) => {
    render(<Panel {...props} />);
    if (title === 'Table style') {
      fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
      // Open at first.
      press(title);
    }
    const summary = screen.getByRole('button', { name: title }).getAttribute('aria-describedby');
    const closed = document.getElementById(summary as string)?.textContent;
    press(title);
    return [closed, screen.getByRole('group', { name: label }).textContent];
  };

  it.each([
    ['Rows and cells', 'Cell padding', 'cellPadding: 4mm'],
    ['Rows and cells', 'Cell padding', 'cellPadding: -1'],
    ['Rows and cells', 'Cell padding', 'cellPadding: [ 4 ]'],
    ['Rows and cells', 'Minimum height', 'row: { height: 20, minHeight: [ 40 ] }'],
    ['When the table crosses a page', 'Continue on next page', 'autoPageBreak: "no"'],
    ['When the table crosses a page', 'Repeat header row', 'repeatHeader: 0'],
    ['When the table crosses a page', 'Do not split', 'keepTogether: "yes"'],
    ['Blanks', 'When there are 0 rows', 'emptyBehavior: true'],
    ['Blanks', 'Merge empty cells', 'mergeEmptyCells: 1'],
    ['Table style', 'Hide header row', 'header: { visuallyHidden: "yes" }'],
  ])('%s says as its row %s does that it cannot show %s', (title, label, written) => {
    const [closed, row] = both({ text: table(`, ${written}`) }, title, label);
    expect(closed?.split(' · ').at(-1)).toBe(`${label} (can't be shown here)`);
    expect(closed).not.toContain(UNSHOWN);
    expect(row).toContain(UNSHOWN);
  });

  it('says so of a table drawn as one block too', () => {
    const text = nested(', keepTogether: [ true ]');
    const said = both({ text, path: NESTED }, 'When the table crosses a page', 'Do not split');
    expect(said).toEqual([
      "Does not cross pages (drawn as one block) · Do not split (can't be shown here)",
      UNSHOWN,
    ]);
  });

  it('says where the table stands, and then what its rows say', () => {
    const text = nested(', keepTogether: "yes"');
    const said = both({ text, path: NESTED }, 'When the table crosses a page', 'Do not split');
    expect(said).toEqual(['Does not cross pages (drawn as one block) · Do not split yes', 'yes']);
  });

  it.each([
    // The rows are auto: their minimum height is a field.
    [
      'row: { minHeight: [ 40 ] }',
      undefined,
      'Row height auto (min 24pt) · Header Auto · Padding 4pt',
    ],
    [
      'row: { height: 20, minHeight: 40 }',
      undefined,
      'Row height fixed 20pt · Header Auto · Padding 4pt · Minimum height 40pt',
    ],
    // No row for the heights in an engine without them.
    ['row: { height: 20, minHeight: [ 40 ] }', [], 'Padding 4pt'],
  ])('sums up the rows of %s where the engine has %s', (written, capabilities, words) => {
    render(<Panel text={table(`, ${written}`)} capabilities={capabilities} />);
    expect(screen.getByText(words)).toBeTruthy();
  });

  it.each([
    ['table.row.height', 'Row height auto (min 24pt) · Header Auto · Padding 4pt'],
    ['table.keepTogether', 'Rows continue · Header repeats · Not split'],
    ['table.mergeEmptyCells', '0 rows: Hide the table · Empty cells: merged left'],
  ])('sums up what an engine with %s alone has', (capability, words) => {
    const text = table(', keepTogether: true, mergeEmptyCells: true');
    render(<Panel text={text} capabilities={[capability]} />);
    expect(screen.getByText(words)).toBeTruthy();
  });

  it.each([
    [['table.style', 'table.header.visuallyHidden'], 'Plain · Header row hidden'],
    // The row says of the switch that it has no effect here.
    [['table.style'], 'Plain · Hide header row On'],
  ])('sums up a hidden header row where the engine has %s as "%s"', (capabilities, words) => {
    const text = table(', header: { visuallyHidden: true }');
    render(<Panel text={text} capabilities={capabilities} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
    press('Table style');
    const heading = screen.getByRole('button', { name: 'Table style' });
    const summary = heading.getAttribute('aria-describedby') as string;
    expect(document.getElementById(summary)?.textContent).toBe(words);
  });

  it('sums up its own fill alone in an engine that takes no style of it', () => {
    const text = table(', style: { backgroundColor: "#ff0000" }');
    render(<Panel text={text} capabilities={[]} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
    press('Table style');
    const heading = screen.getByRole('button', { name: 'Table style' });
    expect(heading.getAttribute('aria-expanded')).toBe('false');
    expect(heading.textContent).toBe('Table styleBackground #ff0000');
  });
});
