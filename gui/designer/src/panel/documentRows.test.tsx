// The settings of the document outside its items that are rows of the key catalog:
// those of a header or footer band. Driven through the panel over a REAL editor:
// what each shows, the bytes an edit leaves, and what a value the row cannot edit
// looks like.

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import {
  addCatalogKey,
  releaseCatalog,
  restoreCatalog,
  shapeKey,
  stateInCatalog,
} from '../testkit/catalogRelease';
import { UNIT_HINT_EN } from '../testkit/unitHint';
import { PropertyPanel } from './PropertyPanel';

afterEach(restoreCatalog);

function Panel({
  text,
  path,
  capabilities,
}: {
  readonly text: string;
  readonly path: string;
  readonly capabilities?: readonly string[];
}) {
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

const UNSHOWN = "This setting has a value that can't be shown or changed here.";
const SHADE = { enum: ['light', 'dark'] };

const doc = () => screen.getByTestId('doc').textContent;
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const press = (name: string) => fireEvent.click(button(name));
const input = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const type = (name: string, value: string) => fireEvent.blur(input(name), { target: { value } });
const select = (name: string) => screen.getByRole<HTMLSelectElement>('combobox', { name });
const pick = (name: string, value: string) => fireEvent.change(select(name), { target: { value } });
const optionsOf = (name: string) =>
  Array.from(select(name).options).map((option) => option.textContent);

describe.each(['header', 'footer'])('the settings of a %s band', (band) => {
  const text = (keys = 'items: []') =>
    `sections:\n  ${band}: { ${keys} }\n  body: { type: flow, items: [] }\n`;
  const open = (keys?: string, capabilities?: readonly string[]) =>
    render(<Panel text={text(keys)} path={`sections.${band}`} capabilities={capabilities} />);

  it('has a row for a key the engine added, which is written and removed', () => {
    addCatalogKey(['Band'], 'shade', SHADE);
    open();
    press('More settings');
    pick('shade', 'dark');
    expect(doc()).toBe(text('items: [], shade: dark'));
    press('Clear shade');
    expect(doc()).toBe(text());
    expect(document.activeElement).toBe(select('shade'));
  });

  it('gives the focus to the first setting when the last key it can only remove goes', () => {
    addCatalogKey(['Band'], 'shade', { ...SHADE, 'x-shojiku-capability': 'band.shade' });
    open('items: [], shade: dark', []);
    press('More settings (1 set)');
    press('Clear shade');
    expect(doc()).toBe(text());
    expect(screen.queryByText('More settings')).toBeNull();
    expect(document.activeElement).toBe(select('Prints on'));
  });

  it('names the pages it is on while unset, and writes the ones picked', () => {
    open();
    expect(optionsOf('Prints on')).toEqual([
      'Every page (not set)',
      'Every page',
      'First page only',
      'All but the first page',
      'Last page only',
    ]);
    expect(screen.queryByRole('button', { name: /^Clear/ })).toBeNull();
    pick('Prints on', 'last_page');
    expect(doc()).toBe(text('items: [], repeat: last_page'));
    // The engine's own is written too, and × is what takes the key away.
    pick('Prints on', 'every_page');
    expect(doc()).toBe(text('items: [], repeat: every_page'));
    press('Clear Prints on');
    expect(doc()).toBe(text());
    expect(document.activeElement).toBe(select('Prints on'));
    press('undo');
    expect(doc()).toBe(text('items: [], repeat: every_page'));
  });

  it('follows the engine to other pages of its own', () => {
    releaseCatalog(shapeKey('Band', 'repeat'), 'x-shojiku-initial', 'last_page');
    open();
    expect(optionsOf('Prints on')[0]).toBe('Last page only (not set)');
  });

  it('shows a word the engine does not know as it is spelled', () => {
    open('items: [], repeat: odd_pages');
    expect(select('Prints on').value).toBe('odd_pages');
    expect(optionsOf('Prints on')).toContain('odd_pages');
  });

  it('takes a height in points, and nothing for a unit or a word', () => {
    open('items: [], height: 40');
    for (const [typed, written] of [
      ['72', '72'],
      ['-3', '-3'],
      ['12.5', '12.5'],
    ]) {
      type('Height', typed);
      expect(doc()).toBe(text(`items: [], height: ${written}`));
    }
    for (const typed of ['4mm', '50%', 'tall']) {
      type('Height', typed);
      expect(doc(), typed).toBe(text('items: [], height: 12.5'));
      expect(input('Height').value).toBe('12.5');
    }
    expect(screen.queryByText(UNIT_HINT_EN)).toBeNull();
    type('Height', '');
    expect(doc()).toBe(text());
  });

  it('steps the height by 4, and not while it is unset', () => {
    open('items: [], height: 40.0625');
    press('Increase Height');
    expect(doc()).toBe(text('items: [], height: 44.0625'));
    press('Decrease Height');
    press('Clear Height');
    expect(doc()).toBe(text());
    expect(document.activeElement).toBe(input('Height'));
    expect(input('Height').placeholder).toBe('');
    expect([button('Increase Height').disabled, button('Decrease Height').disabled]).toEqual([
      true,
      true,
    ]);
  });

  it('says what the height is', () => {
    open();
    press('About Height');
    expect(screen.getByText(/Nominal height of the band/)).toBeTruthy();
  });

  it('says so of values it cannot show, and × removes them', () => {
    open('items: [], repeat: [ last_page ], height: "4mm"');
    expect(screen.getAllByText(UNSHOWN)).toHaveLength(2);
    press('Clear Prints on');
    press('Clear Height');
    expect(doc()).toBe(text());
  });

  it('counts a `~` as unset, and writes over it', () => {
    open('items: [], repeat: ~, height: ~');
    expect(select('Prints on').selectedOptions[0].textContent).toBe('Every page (not set)');
    type('Height', '40');
    expect(doc()).toBe(text('items: [], repeat: ~, height: 40'));
  });

  it('is left out where the engine does not have it, and can be removed where it is set', () => {
    stateInCatalog(shapeKey('Band', 'repeat'), 'x-shojiku-capability', 'band.repeat');
    const { unmount } = open('items: []', []);
    expect(screen.queryByText('Prints on')).toBeNull();
    unmount();
    open('items: [], repeat: last_page', []);
    expect(screen.getByRole('group', { name: 'Prints on' }).textContent).toBe('last_page');
    press('Clear Prints on');
    expect(doc()).toBe(text());
    expect(document.activeElement).toBe(input('Height'));
  });

  it.each(['~', '3', '[ a ]'])('makes no band of %s', (written) => {
    const source = `sections:\n  ${band}: ${written}\n  body: { type: flow, items: [] }\n`;
    render(<Panel text={source} path={`sections.${band}`} />);
    expect(
      screen.getByRole('heading', { name: band === 'header' ? 'Header' : 'Footer' }),
    ).toBeTruthy();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});
