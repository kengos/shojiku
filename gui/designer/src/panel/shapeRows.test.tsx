// The decoration tab of the items that draw one closed outline (an ellipse, a
// check mark) and of a line, driven through PropertyPanel over a real editor.
// They have the rows of every other type, without the picture of a border: none
// of them has four sides.

import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEditor } from '../editor/useEditor';
import type { DefaultsSection } from '../hooks/useDocViews';
import { I18nProvider } from '../i18n/context';
import { addCatalogKey, restoreCatalog } from '../testkit/catalogRelease';
import { flowDocument, ITEM } from '../testkit/entryTable/entry';
import { PropertyPanel } from './PropertyPanel';

afterEach(restoreCatalog);

const STYLES = `styles:
  bold: { borderWidth: 3, borderColor: "#112233" }
  sides: { borderWidth: { top: 3 }, borderColor: { top: "#ff0000" } }
  rule: { borderWidth: { bottom: 1 } }
  red: { borderColor: { top: "#ff0000" } }
`;

interface PanelProps {
  readonly text: string;
  readonly capabilities?: readonly string[];
  readonly onNavigateDefaults?: (section: DefaultsSection) => void;
}

function Harness({ text, ...props }: PanelProps) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path={ITEM} {...props} />
      <button type="button" onClick={editor.undo}>
        undo
      </button>
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

const source = (item: string) => STYLES + flowDocument(item);

/** The decoration tab with every section open, and what each said while closed. */
function open(item: string, capabilities?: readonly string[]) {
  const onNavigateDefaults = vi.fn();
  const { container } = render(
    <Harness
      text={source(item)}
      capabilities={capabilities}
      onNavigateDefaults={onNavigateDefaults}
    />,
  );
  fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
  const toggle = (expanded: boolean) => {
    for (const button of container.querySelectorAll(`h3 button[aria-expanded="${expanded}"]`)) {
      fireEvent.click(button);
    }
  };
  toggle(true);
  const closed = titles();
  toggle(false);
  return { closed, onNavigateDefaults };
}

/** What each section's toggle says: its title, and its summary where it is closed. */
const titles = () =>
  Array.from(document.querySelectorAll('h3 > button'), (button) =>
    Array.from(button.querySelectorAll('span'), (part) => part.textContent),
  );
const rows = () =>
  Array.from(
    document.querySelectorAll('[data-field-row] [id$="-label"]'),
    (label) => label.textContent,
  );
const doc = () => screen.getByTestId('doc').textContent;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const field = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement;
const group = (name: string) => within(screen.getByRole('group', { name }));

function type(name: string, text: string) {
  fireEvent.change(field(name), { target: { value: text } });
  fireEvent.blur(field(name));
}

describe.each(['ellipse', 'checkbox'])('%s', (name) => {
  const item = (style = '', names = '') =>
    `{ type: ${name}${names === '' ? '' : `, styleNames: [ ${names} ]`}${
      style === '' ? '' : `, style: { ${style} }`
    } }`;

  it('has a row for each key it takes, and no picture of a border', () => {
    open(item());
    expect(titles().map(([title]) => title)).toEqual(['Fill and border', 'Opacity', 'Styles']);
    expect(rows()).toEqual(['Background', 'Border width', 'Border color', 'Opacity']);
    expect(screen.queryByText('Border')).toBeNull();
  });

  it('shows the width it is drawn with, and writes the one typed or stepped to', () => {
    open(item());
    expect(field('Border width').placeholder).toBe('1');
    press('Increase Border width');
    expect(doc()).toBe(source(item('borderWidth: 1.5')));
    press('undo');
    type('Border width', '2.5');
    expect(doc()).toBe(source(item('borderWidth: 2.5')));
    type('Border width', '0');
    expect(doc()).toBe(source(item('borderWidth: 0')));
    type('Border width', '');
    expect(doc()).toBe(source(item()));
  });

  it.each(['wide', '-1', '1001'])('writes nothing for the width %s', (typed) => {
    open(item());
    type('Border width', typed);
    expect(field('Border width').value).toBe('');
    expect(doc()).toBe(source(item()));
  });

  it('says which named style a width comes from', () => {
    const { onNavigateDefaults } = open(item('', 'bold'));
    expect(field('Border width').value).toBe('');
    expect(field('Border width').placeholder).toBe('3');
    fireEvent.click(screen.getAllByRole('button', { name: /^From style "bold"/ })[0]);
    expect(onNavigateDefaults).toHaveBeenCalledWith('styles');
  });

  it('says that a named style gives each side a border, on the rows and while closed', () => {
    const { closed, onNavigateDefaults } = open(item('', 'sides'));
    const said = 'From style "sides" (each side has its own border)';
    expect(closed[0]).toEqual(['Fill and border', said]);
    expect([field('Border width').value, field('Border width').placeholder]).toEqual(['', '']);
    expect(screen.getAllByText(said)).toHaveLength(2);
    const color = screen.getByRole('group', { name: 'Border color', description: said });
    expect(within(color).queryByText('Not set')).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: `${said}, Document settings` })[0]);
    expect(onNavigateDefaults).toHaveBeenCalledWith('styles');
  });

  it('does not step from a width by side, and writes the one typed', () => {
    open(item('', 'rule'));
    const steps = () =>
      ['Increase', 'Decrease'].map(
        (step) =>
          (screen.getByRole('button', { name: `${step} Border width` }) as HTMLButtonElement)
            .disabled,
      );
    expect(steps()).toEqual([true, true]);
    expect(screen.queryByText(/cannot be stepped/)).toBeNull();
    type('Border width', '2');
    expect(doc()).toBe(source(item('borderWidth: 2', 'rule')));
    expect(steps()).toEqual([false, false]);
    press('Increase Border width');
    expect(doc()).toBe(source(item('borderWidth: 2.5', 'rule')));
  });

  it('shows the color picked over one by side', () => {
    open(item('borderColor: "#112233"', 'red'));
    expect(group('Border color').getByText('#112233')).toBeTruthy();
    expect(screen.queryByText(/each side has its own/)).toBeNull();
  });

  it.each([
    [
      'borderColor: "#112233"',
      'rule',
      '#112233 · From style "rule" (each side has its own border)',
    ],
    [
      'backgroundColor: "#eeeeee"',
      'rule, red',
      'From style "rule" (each side has its own border) · ' +
        'From style "red" (each side has its own border) · Fill #eeeeee',
    ],
    ['borderWidth: 2', 'sides', '2pt · From style "sides" (each side has its own border)'],
    ['borderWidth: 2, borderColor: "#112233"', 'sides', '2pt · #112233'],
  ])('says each value by side once while closed: %s in %s', (style, names, summary) => {
    expect(open(item(style, names)).closed[0][1]).toBe(summary);
  });

  it('does not show one side of a width by side, and × removes it', () => {
    const { closed } = open(item('borderWidth: { top: 3 }'));
    expect(closed[0][1]).toBe("This setting has a value that can't be shown or changed here.");
    expect(group('Border width').getByText(/each side/i)).toBeTruthy();
    press('Clear Border width');
    expect(doc()).toBe(source(item()));
  });

  it('shows a line type as one without effect, and × removes it', () => {
    open(item('borderStyle: dashed'));
    const row = screen.getByRole('group', {
      name: 'Border type',
      description: 'This setting has no effect here.',
    });
    expect(within(row).getByText('dashed')).toBeTruthy();
    press('Clear Border type');
    expect(doc()).toBe(source(item()));
    expect(rows()).not.toContain('Border type');
  });

  it('says the outline and the fill while closed, those of a named style included', () => {
    expect(open(item('backgroundColor: "#eeeeee"', 'bold')).closed[0]).toEqual([
      'Fill and border',
      '3pt · #112233 · Fill #eeeeee',
    ]);
  });
});

it('says that the border color is the color of the check mark too', () => {
  open('{ type: checkbox }');
  fireEvent.click(screen.getByRole('button', { name: 'About Fill and border' }));
  expect(
    screen.getByText(
      'The border color is also the color of the check mark, even with a border width of 0.',
    ),
  ).toBeTruthy();
});

it('has no such help on an ellipse', () => {
  open('{ type: ellipse }');
  expect(screen.queryByRole('button', { name: 'About Fill and border' })).toBeNull();
});

describe('a line', () => {
  const item = (style = '') =>
    `{ type: line, from: { x: 0, y: 0 }, to: { x: 9, y: 0 }${
      style === '' ? '' : `, style: { ${style} }`
    } }`;
  const kind = () => screen.getByLabelText('Line type') as HTMLSelectElement;
  const kinds = () => Array.from(kind().options, (option) => option.textContent);

  it('has the keys of its own style in the order of the catalog', () => {
    open(item());
    expect(titles().map(([title]) => title)).toEqual(['Line', 'Opacity']);
    expect(rows()).toEqual(['Line color', 'Line type', 'Line width', 'Opacity']);
  });

  it('writes the type picked, a solid one included', () => {
    open(item());
    expect(kinds()).toEqual(['Solid (not set)', 'Solid', 'Double', 'Dashed', 'Dotted']);
    fireEvent.change(kind(), { target: { value: 'dashed' } });
    expect(doc()).toBe(source(item('style: dashed')));
    fireEvent.change(kind(), { target: { value: 'solid' } });
    expect(doc()).toBe(source(item('style: solid')));
    press('Clear Line type');
    expect(doc()).toBe(source(item()));
  });

  it('steps the width by half a point from the one it is drawn with', () => {
    open(item());
    expect(field('Line width').placeholder).toBe('1');
    press('Decrease Line width');
    expect(doc()).toBe(source(item('width: 0.5')));
  });

  it('puts the width back where the one typed is past the largest', () => {
    open(item('width: 2'));
    type('Line width', '1001');
    expect(field('Line width').value).toBe('2');
    type('Line width', '1000');
    expect(doc()).toBe(source(item('width: 1000')));
  });

  it('has a row for a key the engine added to its style, beside the others', () => {
    addCatalogKey(['LineStyle'], 'cap', { enum: ['butt', 'round'], 'x-shojiku-initial': 'butt' });
    open(item());
    expect(rows()).toEqual(['Line color', 'Line type', 'Line width', 'cap', 'Opacity']);
    fireEvent.change(screen.getByLabelText('cap'), { target: { value: 'round' } });
    expect(doc()).toBe(source(item('cap: round')));
  });

  it('offers the types the engine draws', () => {
    open(item(), ['line.style']);
    expect(kinds()).toEqual(['Solid (not set)', 'Solid', 'Double']);
    expect(rows()).toEqual(['Line color', 'Line type', 'Line width']);
  });

  it('has no type on an engine that draws one alone', () => {
    open(item(), []);
    expect(rows()).toEqual(['Line color', 'Line width']);
  });

  it('is on the section before when × takes the last one away', () => {
    open(item('opacity: 0.5'), []);
    press('Clear Opacity');
    expect(titles().map(([title]) => title)).toEqual(['Line']);
    expect(document.activeElement).toBe(document.querySelector('h3 > button'));
  });

  it.each([
    ['style: dashed', 'Dashed'],
    ['style: solid', 'Solid'],
    ['style: dashed, color: "#112233", width: 2', '2pt · #112233 · Dashed'],
    ['cap: round', 'round'],
    ['taper: 2', 'taper 2'],
    ['gap: 2mm', 'gap 2mm'],
    ['mirrored: true', 'mirrored true'],
    ['mirrored: false', 'mirrored false'],
  ])('says every key its rows show as set while closed: %s', (style, summary) => {
    addCatalogKey(['LineStyle'], 'cap', { enum: ['butt', 'round'] });
    addCatalogKey(['LineStyle'], 'taper', { type: 'number' });
    addCatalogKey(['LineStyle'], 'mirrored', { type: 'boolean' });
    addCatalogKey(['LineStyle'], 'gap', { $ref: '#/$defs/Length' });
    expect(open(item(style)).closed[0]).toEqual(['Line', summary]);
  });

  it('is not set while closed where no row is', () => {
    expect(open(item('opacity: 0.5')).closed[0]).toEqual(['Line', 'Not set']);
  });

  it('says its width and color while closed', () => {
    const { closed } = open(item('width: 2, color: "#112233", opacity: 0.5'));
    expect(closed).toEqual([
      ['Line', '2pt · #112233'],
      ['Opacity', '50%'],
    ]);
  });
});
