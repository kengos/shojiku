// The style of a table itself, driven through PropertyPanel over a real editor: the
// rows of its keys, the words of its closed sections, and the format toolbar over the
// same keys. Which keys it takes is the catalog's answer, so the case that depends on
// a new one changes the catalog as an engine release would.

import { itemStyleKeys } from '@shojiku/designer-core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEditor } from '../editor/useEditor';
import type { DefaultsSection } from '../hooks/useDocViews';
import { I18nProvider } from '../i18n/context';
import {
  addCatalogKey,
  itemShape,
  releaseCatalog,
  restoreCatalog,
} from '../testkit/catalogRelease';
import { flowDocument, ITEM } from '../testkit/entryTable/entry';
import { rowsBelow } from '../testkit/rowPlaces';
import { FormatToolbar } from '../toolbar/FormatToolbar';
import { PropertyPanel } from './PropertyPanel';

afterEach(restoreCatalog);

const DOWN = 'writingMode: vertical_rl';
const STYLES = `styles:
  title: { fontWeight: bold, letterSpacing: 2, verticalAlign: bottom, borderRadius: 4 }
  down: { ${DOWN} }
defaults: { style: { fontSize: 12 } }
`;
const FONTS = ['noto-sans-jp', 'biz-udp-gothic'];
const NO_EFFECT = 'This setting has no effect here.';

const braced = (...parts: readonly string[]) => `{ ${parts.filter(Boolean).join(', ')} }`;
const table = (style = '', more = '') =>
  braced(
    'type: table',
    more,
    'data: { key: rows }',
    'columns: [ { label: A } ]',
    style && `style: { ${style} }`,
  );
const source = (body: string) => STYLES + flowDocument(body);

interface PanelProps {
  readonly text: string;
  readonly path?: string;
  readonly capabilities?: readonly string[];
  readonly onNavigateDefaults?: (section: DefaultsSection) => void;
  readonly toolbar?: boolean;
}

function Harness({ text, path = ITEM, toolbar = false, ...props }: PanelProps) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      {toolbar ? (
        <div data-testid="toolbar">
          <FormatToolbar controller={editor} path={path} fontFamilies={FONTS} usage={null} />
        </div>
      ) : null}
      <PropertyPanel controller={editor} path={path} fontFamilies={FONTS} {...props} />
      <button type="button" onClick={editor.undo}>
        undo
      </button>
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

/** What each section's toggle says: its title, and its summary where it is closed. */
const sections = () =>
  Array.from(document.querySelectorAll('h3 > button'), (button) =>
    Array.from(button.querySelectorAll('span'), (part) => part.textContent),
  );
const titles = () => sections().map(([title]) => title);

/** The decoration tab with every section open, and what each said while closed. */
function open(body: string, props: Omit<PanelProps, 'text'> = {}) {
  render(<Harness text={source(body)} {...props} />);
  const panel = document.querySelector('[role="tablist"]')?.parentElement as HTMLElement;
  fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
  const toggle = (expanded: boolean) => {
    for (const button of panel.querySelectorAll(`h3 button[aria-expanded="${expanded}"]`)) {
      fireEvent.click(button);
    }
  };
  toggle(true);
  const closed = new Map(sections().map(([title, said]) => [title, said]));
  toggle(false);
  return closed;
}

const section = (id: string) => document.querySelector(`[data-section="${id}"]`) as HTMLElement;
const rows = (root: ParentNode = document) =>
  Array.from(
    root.querySelectorAll('[data-field-row] [id$="-label"]'),
    (label) => label.textContent,
  );
const doc = () => screen.getByTestId('doc').textContent;
/** The keys of the table itself that are in no section: each row's style has a
 * disclosure of the same name, inside its section. */
const more = () =>
  screen
    .queryAllByRole('button', { name: /^More settings( \(|$)/ })
    .find((button) => button.closest('[data-section]') === null);
const openMore = () => fireEvent.click(more() as HTMLElement);
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

/** The controls of the section of the text of the whole table: the header row and the
 * body rows have fields of the same names. */
const text = () => within(section('table.text'));
const field = (name: string) => text().getByRole('textbox', { name }) as HTMLInputElement;
const select = (name: string) =>
  within(section('table.text')).getByRole('combobox', { name }) as HTMLSelectElement;
const chosen = (control: HTMLSelectElement) => control.selectedOptions[0].textContent;
const pick = (control: HTMLElement, value: string) =>
  fireEvent.change(control, { target: { value } });
function type(name: string, typed: string) {
  fireEvent.change(field(name), { target: { value: typed } });
  fireEvent.blur(field(name));
}

const TEXT = [
  'Font size',
  'Font family',
  'Weight',
  'Style',
  'Text alignment',
  'Line height',
  'Color',
  'Letter spacing',
  'Vertical alignment',
];
const WRAPPING = ['Line-break rules', 'Punctuation spacing', 'Hanging punctuation'];
const VERTICAL = ['Character orientation', 'Horizontal in vertical'];
const TITLES = [
  'Table style',
  'Text (whole table)',
  'Vertical text & line breaks',
  'Border',
  'Header row format',
  'Body row format',
  'Conditional formatting',
  'Named styles (whole table)',
];

it('has a row for a key the engine added, a pick writes it and × removes it', () => {
  addCatalogKey(['Style'], 'textGlow', {
    enum: ['none', 'soft'],
    'x-shojiku-inherited': false,
    'x-shojiku-initial': 'none',
  });
  releaseCatalog(itemShape('table'), 'x-shojiku-style-keys', [
    ...itemStyleKeys('table'),
    'textGlow',
  ]);
  open(table());
  openMore();
  pick(screen.getByRole('combobox', { name: 'textGlow' }), 'soft');
  expect(doc()).toBe(source(table('textGlow: soft')));
  press('Clear textGlow');
  expect(doc()).toBe(source(table()));
});

it('moves the focus to the last section once the last of "More settings" goes', () => {
  addCatalogKey(['Style'], 'textGlow', { type: 'string' });
  open(table('textGlow: soft'));
  expect(more()?.textContent).toBe('More settings (1 set)');
  openMore();
  press('Clear textGlow');
  expect(more()).toBeUndefined();
  expect(document.activeElement?.textContent).toMatch(/^Named styles/);
});

describe('the rows', () => {
  const typesetting = (vertical: boolean) => [
    'Writing direction',
    ...(vertical ? VERTICAL : []),
    ...WRAPPING,
  ];

  it('are one for each key the table takes, in the sections it had', () => {
    open(table());
    expect(titles()).toEqual(TITLES);
    expect(rows(section('table.text'))).toEqual(TEXT);
    expect(rows(section('table.typesetting'))).toEqual(typesetting(false));
    expect(rows(section('table.border'))).toEqual([]);
    expect(rows(section('table.style'))).toEqual(['Hide header row']);
    expect(rowsBelow(section('table.text'))).toEqual(['Font family']);
    expect(more()).toBeUndefined();
  });

  it.each([
    ['by itself', table(DOWN), ITEM],
    ['by a named style', table('', 'styleNames: [ down ]'), ITEM],
    [
      'by a container around it',
      braced('type: container', `style: { ${DOWN} }`, `items: [ ${table()} ]`),
      `${ITEM}.items[0]`,
    ],
  ])('are those for vertical text too where the table is vertical %s', (_, body, path) => {
    open(body, { path });
    expect(rows(section('table.typesetting'))).toEqual(typesetting(true));
  });

  it('write what is picked, `normal` and the value the table has anyway included', () => {
    open(table());
    pick(select('Weight'), 'bold');
    pick(select('Style'), 'normal');
    pick(select('Text alignment'), 'left');
    pick(select('Vertical alignment'), 'top');
    expect(doc()).toBe(
      source(table('fontWeight: bold, fontStyle: normal, textAlign: left, verticalAlign: top')),
    );
    press('undo');
    expect(doc()).toBe(source(table('fontWeight: bold, fontStyle: normal, textAlign: left')));
  });

  it('show what a table starts at, what a style and the document give, and where it is from', () => {
    const onNavigateDefaults = vi.fn();
    open(table(), { onNavigateDefaults });
    expect(chosen(select('Vertical alignment'))).toBe('Middle (not set)');
    expect(chosen(select('Weight'))).toBe('Regular (not set)');
    expect(field('Font size').placeholder).toBe('12');
    expect(field('Line height').placeholder).toBe('1.4');
    fireEvent.click(text().getByRole('button', { name: /^From document defaults/ }));
    expect(onNavigateDefaults).toHaveBeenLastCalledWith('defaults');
  });

  it('uncover the value of a named style once × removes the table’s own', () => {
    const styled = (style = '') => table(style, 'styleNames: [ title ]');
    const onNavigateDefaults = vi.fn();
    open(styled('fontWeight: normal, letterSpacing: 1, verticalAlign: top'), {
      onNavigateDefaults,
    });
    press('Clear Weight');
    expect(document.activeElement).toBe(select('Weight'));
    press('Clear Letter spacing');
    press('Clear Vertical alignment');
    expect(doc()).toBe(source(styled()));
    expect(chosen(select('Weight'))).toBe('Bold (not set)');
    expect(chosen(select('Vertical alignment'))).toBe('Bottom (not set)');
    expect(field('Letter spacing').placeholder).toBe('2');
    fireEvent.click(text().getAllByRole('button', { name: /^From style "title"/ })[0]);
    expect(onNavigateDefaults).toHaveBeenLastCalledWith('styles');
    // The corner radius of that style does nothing on a table and is not the table's.
    expect(rows(section('table.border'))).toEqual([]);
  });

  it('refuse a size, a line height and a spacing the engine cannot draw', () => {
    open(table());
    for (const typed of ['abc', '0', '-1', '1001']) {
      type('Font size', typed);
      type('Line height', typed);
      expect([field('Font size').value, field('Line height').value]).toEqual(['', '']);
    }
    type('Letter spacing', '50%');
    expect(doc()).toBe(source(table()));
  });

  it('write a step in one undo step, with every decimal', () => {
    open(table('fontSize: 4.0625'));
    fireEvent.click(text().getByRole('button', { name: 'Increase Font size' }));
    expect(doc()).toBe(source(table('fontSize: 5.0625')));
    press('undo');
    expect(doc()).toBe(source(table('fontSize: 4.0625')));
  });

  it('take a key with nothing after it for one that is not there', () => {
    const closed = open(table('fontSize: ~, lineBreak: ~, backgroundColor: ~, borderRadius: ~'));
    expect(closed.get('Text (whole table)')).toBe('Not set');
    expect(closed.get('Vertical text & line breaks')).toBe('Not set');
    expect(closed.get('Border')).toBe('Grid 0.5pt (default)');
    expect(screen.queryByRole('button', { name: /^Clear / })).toBeNull();
  });

  it('say of a value none can show that it cannot be shown, and × removes it', () => {
    const closed = open(
      table(
        'fontSize: -5, fontWeight: heavy, textAlign: { a: 1 }, textCombineUpright: { digits: x }',
      ),
    );
    expect(closed.get('Text (whole table)')).toBe(
      "heavy · Font size (can't be shown here) · Text alignment (can't be shown here)",
    );
    expect(closed.get('Vertical text & line breaks')).toBe(
      "Horizontal in vertical (can't be shown here)",
    );
    press('Clear Font size');
    press('Clear Weight');
    press('Clear Text alignment');
    press('Clear Horizontal in vertical');
    expect(doc()).toBe(source(table()));
  });
});

describe('a key a table does not take', () => {
  it('has a row with its value while it is set, and × removes it', () => {
    const closed = open(
      table('borderRadius: 4, opacity: 0.5, overflow: hidden, textDecoration: underline'),
    );
    expect(titles()).toEqual([
      ...TITLES.slice(0, 3),
      'Overflow',
      'Border',
      'Opacity',
      ...TITLES.slice(4),
    ]);
    expect(closed.get('Border')).toBe('Grid 0.5pt (default) · Corner radius 4pt');
    expect(closed.get('Opacity')).toBe('50%');
    expect(closed.get('Overflow')).toBe('Cut off at the edge');
    expect(closed.get('Text (whole table)')).toBe('Underline');
    const radius = screen.getByRole('group', { name: 'Corner radius', description: NO_EFFECT });
    expect(within(radius).queryByRole('textbox')).toBeNull();
    // What they would do is not explained where they do nothing.
    expect(screen.queryByRole('button', { name: 'About Overflow' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'About Opacity' })).toBeNull();
    press('Clear Corner radius');
    expect(document.activeElement?.textContent).toBe('Border');
    press('Clear Content overflow');
    expect(document.activeElement?.textContent).toBe('Border');
    press('Clear Opacity');
    expect(document.activeElement?.textContent).toBe('Header row format');
    press('Clear Underline & strikethrough');
    expect(document.activeElement).toBe(select('Vertical alignment'));
    expect(doc()).toBe(source(table()));
    expect(titles()).toEqual(TITLES);
  });

  it('is the fill, which the first section says where to set instead', () => {
    const closed = open(table('backgroundColor: "#ff0000"'));
    expect(closed.get('Table style')).toBe('Plain · Background #ff0000');
    const fill = within(section('table.style'));
    expect(
      fill.getByRole('group', {
        name: 'Background',
        description: 'This fill is not drawn on a table. Use the table style below to shade rows.',
      }).textContent,
    ).toContain('#ff0000');
    expect(screen.getAllByText(/^This fill is not drawn/)).toHaveLength(1);
    press('Clear Background');
    expect(document.activeElement?.textContent).toBe('Table style');
    expect(doc()).toBe(source(table()));
    expect(rows(section('table.style'))).toEqual(['Hide header row']);
  });
});

describe('the border', () => {
  const BORDER = 'borderWidth: { top: 1 }, borderColor: "#ff0000", borderStyle: dashed';

  it('stays a picture, whose keys have no row', () => {
    const closed = open(table(BORDER));
    expect(closed.get('Border')).toBe('Outer frame (per side) · Dashed · #ff0000');
    const border = within(section('table.border'));
    expect(border.getByRole('button', { name: 'All sides' })).toBeTruthy();
    expect(border.queryByLabelText('Corner radius')).toBeNull();
    expect(rows(section('table.border'))).toEqual([]);
  });

  it('starts the pen of another table over', () => {
    const text = `${source(table())}      - ${table()}\n`;
    const { rerender } = render(<Harness text={text} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
    fireEvent.click(screen.getByRole('button', { name: /^Border/ }));
    const pen = () => screen.getByRole('textbox', { name: 'Line width' }) as HTMLInputElement;
    fireEvent.change(pen(), { target: { value: '3' } });
    fireEvent.blur(pen());
    expect(pen().value).toBe('3');
    rerender(<Harness text={text} path="sections.body.items[1]" />);
    expect(pen().value).toBe('1');
  });

  it('has rows to remove its keys where the engine has none of it', () => {
    const closed = open(table('borderWidth: 1, borderColor: "#ff0000"'), {
      capabilities: ['table.style'],
    });
    expect(closed.get('Border')).toBe('Border width 1pt · Border color #ff0000');
    expect(screen.queryByRole('button', { name: 'All sides' })).toBeNull();
    press('Clear Border width');
    press('Clear Border color');
    expect(titles()).toEqual(TITLES.filter((title) => !/^(Vert|Border|Cond)/.test(title)));
    expect(document.activeElement?.textContent).toBe('Header row format');
  });
});

describe('on an older engine', () => {
  it('has no row for what it does not list', () => {
    open(table(), { capabilities: ['table.style'] });
    expect(rows(section('table.text'))).toEqual([
      'Font size',
      'Font family',
      'Text alignment',
      'Line height',
      'Color',
    ]);
    expect(section('table.typesetting')).toBeNull();
  });

  it('has the vertical alignment only where the cells follow the table', () => {
    const own = ['table.style', 'style.verticalAlign'];
    open(table('verticalAlign: top'), { capabilities: own });
    expect(
      screen.getByRole('group', { name: 'Vertical alignment', description: NO_EFFECT }),
    ).toBeTruthy();
    press('Clear Vertical alignment');
    expect(rows(section('table.text'))).not.toContain('Vertical alignment');
  });

  it('that takes no style of a table, only shows and removes what is set', () => {
    const closed = open(table('fontSize: 9, backgroundColor: "#ff0000", lineBreak: strict'), {
      capabilities: ['style.lineBreak', 'style.backgroundColor'],
    });
    expect([...closed]).toEqual([
      ['Table style', 'Background #ff0000'],
      ['Text (whole table)', '9pt'],
      ['Vertical text & line breaks', 'Strict'],
      ['Named styles (whole table)', 'None'],
    ]);
    expect(document.querySelectorAll('[data-field-row]')).toHaveLength(3);
    expect(screen.queryByRole('checkbox', { name: 'Banded rows' })).toBeNull();
    expect(document.querySelectorAll('[data-field-row] select')).toHaveLength(0);
    press('Clear Background');
    expect(document.activeElement?.textContent).toBe('Text (whole table)');
    press('Clear Font size');
    press('Clear Line-break rules');
    expect(titles()).toEqual(['Named styles (whole table)']);
    expect(doc()).toBe(source(table()));
  });

  it('that takes no style of a table has no picture of its border', () => {
    const capabilities = ['style.border', 'style.border.sides', 'style.borderStyle'];
    open(table('borderWidth: 1, borderColor: "#ff0000", borderStyle: dashed'), { capabilities });
    expect(screen.queryByRole('button', { name: 'All sides' })).toBeNull();
    for (const name of ['Border width', 'Border color', 'Border type']) {
      expect(screen.getByRole('group', { name, description: NO_EFFECT })).toBeTruthy();
      press(`Clear ${name}`);
    }
    expect(titles()).toEqual(['Named styles (whole table)']);
    expect(doc()).toBe(source(table()));
  });

  it.each([
    [[], NO_EFFECT],
    [
      ['table.style'],
      'This fill is not drawn on a table. Use the table style below to shade rows.',
    ],
  ])('with %j sends the reader of a fill to the table styles only where they are', (own, said) => {
    const capabilities = ['style.backgroundColor', ...own];
    open(table('backgroundColor: "#ff0000"'), { capabilities });
    expect(screen.getByRole('group', { name: 'Background', description: said })).toBeTruthy();
  });
});

describe('the `?` of a section', () => {
  it.each([
    ['Text (whole table)', /every cell starts from.*rule in "Conditional formatting"/],
    ['Vertical text & line breaks', /apply to the text in every cell/],
  ])('explains %s', (name, words) => {
    open(table());
    press(`About ${name}`);
    expect(screen.getByText(words)).toBeTruthy();
  });

  it('is there beside a key without effect too', () => {
    open(table('textDecoration: underline'));
    expect(screen.getByRole('button', { name: 'About Text (whole table)' })).toBeTruthy();
  });

  it('says nothing of the border, whose picture has its own', () => {
    open(table());
    expect(screen.queryByRole('button', { name: 'About Border' })).toBeNull();
  });
});

describe('the format toolbar', () => {
  const bar = () => within(screen.getByTestId('toolbar'));

  it('writes the keys the rows show', () => {
    open(table(), { toolbar: true });
    fireEvent.click(bar().getByRole('button', { name: 'Bold' }));
    expect(doc()).toBe(source(table('fontWeight: bold')));
    expect(chosen(select('Weight'))).toBe('Bold');
    pick(select('Weight'), 'normal');
    expect(bar().getByRole('button', { name: 'Bold' }).getAttribute('aria-pressed')).toBe('false');
  });
});
