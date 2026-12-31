// The style of a box that holds other items, driven through PropertyPanel over a
// real editor. Which keys it has is the catalog's answer, so the cases that depend
// on one change the catalog as an engine release would.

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
import { PropertyPanel } from './PropertyPanel';

afterEach(restoreCatalog);

const DOWN = 'writingMode: vertical_rl';
const STYLES = `styles:
  title: { fontWeight: bold, letterSpacing: 2, overflow: hidden }
  down: { ${DOWN} }
defaults: { style: { fontSize: 12 } }
`;
const FONTS = ['noto-sans-jp', 'biz-udp-gothic'];

const braced = (...parts: readonly string[]) => `{ ${parts.filter(Boolean).join(', ')} }`;
const container = (style = '', more = '') =>
  braced('type: container', more, 'items: []', style && `style: { ${style} }`);
const source = (body: string) => STYLES + flowDocument(body);

interface PanelProps {
  readonly text: string;
  readonly path?: string;
  readonly capabilities?: readonly string[];
  readonly onNavigateDefaults?: (section: DefaultsSection) => void;
}

function Harness({ text, path = ITEM, ...props }: PanelProps) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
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

const rows = (root: ParentNode = document) =>
  Array.from(
    root.querySelectorAll('[data-field-row] [id$="-label"]'),
    (label) => label.textContent,
  );
const doc = () => screen.getByTestId('doc').textContent;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const field = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement;
const select = (name: string) => screen.getByRole('combobox', { name }) as HTMLSelectElement;
const options = (name: string) => Array.from(select(name).options, (option) => option.textContent);
const pick = (name: string, value: string) => fireEvent.change(select(name), { target: { value } });

function type(name: string, text: string) {
  fireEvent.change(field(name), { target: { value: text } });
  fireEvent.blur(field(name));
}

/** Adds a key no code here knows to a style and to the shape at `place`. */
function addGlow(place: readonly string[], keys: readonly string[]) {
  addCatalogKey(['Style'], 'textGlow', {
    enum: ['none', 'soft'],
    'x-shojiku-inherited': false,
    'x-shojiku-initial': 'none',
  });
  releaseCatalog(place, 'x-shojiku-style-keys', [...keys, 'textGlow']);
}

const TEXT = [
  'Font size',
  'Font family',
  'Weight',
  'Style',
  'Text alignment',
  'Line height',
  'Color',
];
const WRAPPING = ['Line-break rules', 'Punctuation spacing', 'Hanging punctuation'];
const VERTICAL = ['Character orientation', 'Horizontal in vertical'];

describe('a container', () => {
  const listed = (vertical: boolean) => [
    ...TEXT,
    'Letter spacing',
    'Writing direction',
    ...(vertical ? VERTICAL : []),
    ...WRAPPING,
    'Content overflow',
    'Background',
    'Corner radius',
    'Opacity',
  ];

  it('has a row for each key it takes, and no other for them', () => {
    open(container());
    expect(rows()).toEqual(listed(false));
    expect(titles()).toEqual([
      'Text',
      'Vertical text & line breaks',
      'Overflow',
      'Fill and border',
      'Opacity',
      'Styles',
    ]);
    expect(rowsBelow(document)).toEqual(['Font family', ...WRAPPING]);
    expect(screen.getAllByLabelText('Corner radius')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'More settings' })).toBeNull();
  });

  it('has a row for a key the engine added, a pick writes it and × removes it', () => {
    addGlow(itemShape('container'), itemStyleKeys('container'));
    open(container());
    press('More settings');
    expect(options('textGlow')).toEqual(['none (not set)', 'none', 'soft']);
    pick('textGlow', 'soft');
    expect(doc()).toBe(source(container('textGlow: soft')));
    press('Clear textGlow');
    expect(doc()).toBe(source(container()));
  });

  it('opens on its fill', () => {
    render(<Harness text={source(container())} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
    expect(rows()).toEqual(['Background', 'Corner radius']);
  });

  it.each([
    ['by itself', container(DOWN), ITEM],
    ['by a named style', container('', 'styleNames: [ down ]'), ITEM],
    [
      'by a container around it',
      braced('type: container', `style: { ${DOWN} }`, `items: [ ${container()} ]`),
      `${ITEM}.items[0]`,
    ],
  ])('has the rows for vertical text where it is vertical %s', (_, body, path) => {
    open(body, { path });
    expect(rows()).toEqual(listed(true));
  });

  it('keeps a key for vertical text that a horizontal one has, until × removes it', () => {
    open(container('textOrientation: upright'));
    expect(select('Character orientation').value).toBe('upright');
    press('Clear Character orientation');
    expect(doc()).toBe(source(container()));
    expect(rows()).toEqual(listed(false));
  });

  it('shows a key it does not take with its value, and × removes the key and the row', () => {
    const closed = open(container('verticalAlign: middle, textOverflow: clip'));
    expect(closed[0]).toEqual(['Text', 'Middle']);
    expect(closed[2]).toEqual(['Overflow', 'Cut off at the edge']);
    const row = screen.getByRole('group', {
      name: 'Text overflow',
      description: 'This setting has no effect here.',
    });
    expect(within(row).queryByRole('combobox')).toBeNull();
    press('Clear Text overflow');
    expect(document.activeElement).toBe(select('Content overflow'));
    press('Clear Vertical alignment');
    expect(doc()).toBe(source(container()));
    expect(rows()).toEqual(listed(false));
  });

  it('shows what a style and the document give, names each, and × uncovers it', () => {
    const onNavigateDefaults = vi.fn();
    const styled = (style = '') => container(style, 'styleNames: [ title ]');
    open(styled('fontWeight: normal, letterSpacing: 1, overflow: visible'), { onNavigateDefaults });
    expect(field('Font size').placeholder).toBe('12');
    press('Clear Weight');
    press('Clear Letter spacing');
    press('Clear Content overflow');
    expect(doc()).toBe(source(styled()));
    expect(select('Weight').selectedOptions[0].textContent).toBe('Bold (not set)');
    expect(select('Content overflow').selectedOptions[0].textContent).toBe(
      'Cut off at the edge (not set)',
    );
    expect(field('Letter spacing').placeholder).toBe('2');
    expect(document.activeElement).toBe(select('Content overflow'));
    fireEvent.click(screen.getAllByRole('button', { name: /^From style "title"/ })[0]);
    expect(onNavigateDefaults).toHaveBeenCalledWith('styles');
  });

  it('refuses a size, a line height and a corner radius the engine cannot draw', () => {
    open(container());
    for (const typed of ['abc', '0', '-1', '1001']) {
      type('Font size', typed);
      type('Line height', typed);
      expect([field('Font size').value, field('Line height').value]).toEqual(['', '']);
    }
    type('Corner radius', '-1');
    expect(doc()).toBe(source(container()));
  });

  it('writes a step in one undo step', () => {
    open(container('lineHeight: 1.25'));
    press('Increase Line height');
    expect(doc()).toBe(source(container('lineHeight: 1.35')));
    press('undo');
    expect(doc()).toBe(source(container('lineHeight: 1.25')));
  });

  it('takes a key with nothing after it for one that is not there', () => {
    const closed = open(container('fontSize: ~, overflow: ~, opacity: ~, borderRadius: ~'));
    expect(closed.slice(0, 5).map(([, said]) => said)).toEqual(Array(5).fill('Not set'));
    expect(screen.queryByRole('button', { name: /^Clear / })).toBeNull();
  });

  it('says closed what its rows say of a value none of them can show', () => {
    const closed = open(container('fontSize: -5, overflow: [ hidden ]'));
    const said = "This setting has a value that can't be shown or changed here.";
    expect([closed[0][1], closed[2][1]]).toEqual([said, said]);
    press('Clear Font size');
    press('Clear Content overflow');
    expect(doc()).toBe(source(container()));
  });

  it('keeps a border by side to the picture', () => {
    const closed = open(container('borderWidth: { top: 1 }, borderRadius: 3'));
    expect(closed[3]).toEqual(['Fill and border', 'Border on · Corner radius 3pt']);
    expect(rows()).toEqual(listed(false));
  });

  it('has no row for what an engine does not list, and no picture without a border', () => {
    open(container('borderWidth: 1'), { capabilities: [] });
    expect(rows()).toEqual([
      ...TEXT.filter((label) => !/^(Weight|Style)$/.test(label)),
      'Border width',
    ]);
    expect(screen.queryByRole('button', { name: 'All sides' })).toBeNull();
    press('Clear Border width');
    expect(titles()).toEqual(['Text', 'Styles']);
  });

  it.each([
    ['Text', /Items placed inside it use these settings/],
    ['Vertical text & line breaks', /apply to the text inside this container/],
    ['Overflow', /items that stick out of the container/],
    ['Opacity', /only to this item's own fill and border/],
  ])('explains %s', (section, words) => {
    open(container());
    press(`About ${section}`);
    expect(screen.getByText(words)).toBeTruthy();
  });

  it('says nothing of the fill, which does what it says', () => {
    open(container());
    expect(screen.queryByRole('button', { name: 'About Fill and border' })).toBeNull();
  });
});
