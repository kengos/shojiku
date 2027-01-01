// The decoration tab of the items that draw text of their own (a text, a page
// number, a list), driven through PropertyPanel over a real editor. Which keys
// each has is the catalog's answer, so the cases that depend on one change the
// catalog as an engine release would.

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
  shapeKey,
} from '../testkit/catalogRelease';
import { flowDocument, ITEM } from '../testkit/entryTable/entry';
import { rowsBelow } from '../testkit/rowPlaces';
import { PropertyPanel } from './PropertyPanel';

afterEach(restoreCatalog);

const STYLES = `styles:
  title: { fontWeight: bold, letterSpacing: 2 }
  down: { writingMode: vertical_rl }
  odd: { textCombineUpright: [ 2 ] }
`;
const FONTS = ['noto-sans-jp', 'biz-udp-gothic'];
const DOWN = 'writingMode: vertical_rl';

const TYPES = {
  text: 'type: text, text: a',
  page_number: 'type: page_number',
  list: 'type: list, data: { key: rows }',
} as const;
type TextType = keyof typeof TYPES;
const NAMES = Object.keys(TYPES) as TextType[];

const item = (type: TextType, style = '', more = '') =>
  `{ ${TYPES[type]}${more === '' ? '' : `, ${more}`}${style === '' ? '' : `, style: { ${style} }`} }`;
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

const rows = () =>
  Array.from(
    document.querySelectorAll('[data-field-row] [id$="-label"]'),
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

const TEXT_ROWS = [
  'Font size',
  'Weight',
  'Style',
  'Text alignment',
  'Line height',
  'Color',
  'Letter spacing',
  'Underline & strikethrough',
];
const WRAPPING = ['Line-break rules', 'Punctuation spacing', 'Hanging punctuation'];
const VERTICAL = ['Character orientation', 'Horizontal in vertical'];
const BOX = ['Background', 'Corner radius', 'Opacity'];
/** The rows of a type, without the font's, whose label has another place. */
const listed = (name: TextType, vertical: boolean) => [
  TEXT_ROWS[0],
  'Font family',
  ...TEXT_ROWS.slice(1),
  ...(name === 'list' ? [] : ['Vertical alignment']),
  'Writing direction',
  ...(vertical ? VERTICAL : []),
  ...(name === 'list' ? [] : [...WRAPPING, 'Text overflow']),
  ...BOX,
];

/** The rows of choices whose words need the full width. */
const LONG_CHOICES = [...VERTICAL, ...WRAPPING, 'Text overflow'];

describe.each(NAMES)('%s', (name) => {
  it('has a row for each key it takes, and no other for them', () => {
    open(item(name));
    expect(rows()).toEqual(listed(name, false));
    expect(titles()).toEqual([
      'Text',
      'Vertical text & line breaks',
      ...(name === 'list' ? [] : ['Overflow']),
      'Fill and border',
      'Opacity',
      'Styles',
    ]);
    expect(screen.queryByRole('button', { name: 'More settings' })).toBeNull();
  });

  it('has the rows for vertical text where it is vertical, by itself or by a style', () => {
    open(item(name, DOWN));
    expect(rows()).toEqual(listed(name, true));
    pick('Writing direction', '');
    expect(rows()).toEqual(listed(name, false));
    fireEvent.click(screen.getByRole('checkbox', { name: 'down' }));
    expect(rows()).toEqual(listed(name, true));
  });

  it('has the font and the long choices below their labels, and the rest beside', () => {
    open(item(name, DOWN));
    const taken = listed(name, true).filter((label) => LONG_CHOICES.includes(label));
    expect(rowsBelow(document)).toEqual(['Font family', ...taken]);
  });

  it('has them inside a vertical container', () => {
    open(`{ type: container, style: { ${DOWN} }, items: [${item(name)}] }`, {
      path: `${ITEM}.items[0]`,
    });
    expect(rows()).toEqual(listed(name, true));
    expect(options('Writing direction')[0]).toBe('Vertical (not set)');
  });

  it('keeps a key for vertical text that a horizontal one has, until × removes it', () => {
    open(item(name, 'textOrientation: upright'));
    expect(select('Character orientation').value).toBe('upright');
    expect(rows()).not.toContain('Horizontal in vertical');
    press('Clear Character orientation');
    expect(doc()).toBe(source(item(name)));
    expect(rows()).not.toContain('Character orientation');
  });

  it('has a row for a key the engine added, and a pick writes it', () => {
    addCatalogKey(['Style'], 'textGlow', {
      enum: ['none', 'soft'],
      'x-shojiku-inherited': false,
      'x-shojiku-initial': 'none',
    });
    releaseCatalog(itemShape(name), 'x-shojiku-style-keys', [...itemStyleKeys(name), 'textGlow']);
    open(item(name));
    press('More settings');
    expect(options('textGlow')).toEqual(['none (not set)', 'none', 'soft']);
    pick('textGlow', 'soft');
    expect(doc()).toBe(source(item(name, 'textGlow: soft')));
  });

  it('shows what a named style gives, and × removes what is written over it', () => {
    const onNavigateDefaults = vi.fn();
    const styled = (style = '') => item(name, style, 'styleNames: [ title ]');
    open(styled('fontWeight: normal, letterSpacing: 1'), { onNavigateDefaults });
    press('Clear Weight');
    press('Clear Letter spacing');
    expect(doc()).toBe(source(styled()));
    expect(select('Weight').selectedOptions[0].textContent).toBe('Bold (not set)');
    expect(field('Letter spacing').placeholder).toBe('2');
    fireEvent.click(screen.getAllByRole('button', { name: /^From style "title"/ })[0]);
    expect(onNavigateDefaults).toHaveBeenCalledWith('styles');
  });

  it('takes a key with nothing after it for one that is not there', () => {
    const closed = open(item(name, 'fontSize: ~, fontFamily: ~, color: ~, writingMode: ~'));
    expect(closed.slice(0, 2).map(([, said]) => said)).toEqual(['Not set', 'Not set']);
    expect(rows()).toEqual(listed(name, false));
    expect(screen.queryByRole('button', { name: /^Clear / })).toBeNull();
  });

  it('suggests the fonts the host has, and takes any other', () => {
    open(item(name));
    const font = () => screen.getByRole('combobox', { name: 'Font family' }) as HTMLInputElement;
    expect(Array.from(font().list?.options ?? [], ({ value }) => value)).toEqual(FONTS);
    fireEvent.blur(font(), { target: { value: 'gf-lato' } });
    expect(doc()).toBe(source(item(name, 'fontFamily: gf-lato')));
  });

  it.each(['abc', '0', '-1', '1001'])(
    'refuses a size of %s, and one the engine cannot draw',
    (typed) => {
      open(item(name));
      type('Font size', typed);
      type('Line height', typed);
      expect([field('Font size').value, field('Line height').value]).toEqual(['', '']);
      expect(doc()).toBe(source(item(name)));
    },
  );

  it('says closed what its rows say of a value none of them can show', () => {
    const closed = open(item(name, 'fontSize: -5, textCombineUpright: [ 2 ]'));
    const said = "This setting has a value that can't be shown or changed here.";
    const labels = ['Font size', 'Horizontal in vertical'];
    expect(closed.slice(0, 2).map(([, summary]) => summary)).toEqual(
      labels.map((label) => `${label} (can't be shown here)`),
    );
    for (const label of labels) {
      expect(screen.getByRole('group', { name: label }).textContent).toContain(said);
      press(`Clear ${label}`);
    }
    expect(doc()).toBe(source(item(name)));
  });

  it('names a value no row can show where a named style gives it', () => {
    open(item(name, DOWN, 'styleNames: [ odd ]'));
    expect(options('Horizontal in vertical')[0]).toBe('Invalid value (not set)');
  });

  it('says each value it is set with while closed', () => {
    const style = `fontSize: 12, fontWeight: bold, lineHeight: 1.5, ${DOWN}, opacity: 0.5`;
    expect(
      open(item(name, style)).filter(([, said]) => !/^(None|Not set)$/.test(said ?? '')),
    ).toEqual([
      ['Text', '12pt · Bold · Line height 1.5'],
      ['Vertical text & line breaks', 'Vertical'],
      ['Opacity', '50%'],
    ]);
  });

  it('says of a decoration of none that it is set, and nothing twice', () => {
    const [text] = open(item(name, 'fontSize: 12, textDecoration: none'));
    expect(text).toEqual(['Text', '12pt · Underline & strikethrough None']);
  });

  it('has no row for a weight or a slant on an engine that takes neither', () => {
    open(item(name), { capabilities: [] });
    expect(rows()).toEqual(['Font size', 'Font family', 'Text alignment', 'Line height', 'Color']);
  });
});

describe('the values the engine starts a text at', () => {
  it('are what a row shows and steps from', () => {
    releaseCatalog(shapeKey('Style', 'letterSpacing'), 'x-shojiku-initial', 7);
    releaseCatalog(shapeKey('Style', 'opacity'), 'x-shojiku-initial', 0.5);
    open(item('text'));
    expect([field('Letter spacing').placeholder, field('Opacity').placeholder]).toEqual([
      '7',
      '50',
    ]);
    press('Increase Letter spacing');
    press('Increase Opacity');
    expect(doc()).toBe(source(item('text', 'letterSpacing: 7.5, opacity: 0.6')));
  });
});

describe('a key a list does not take', () => {
  it('shows its value and × removes it, and the section goes with its last row', () => {
    const closed = open(item('list', 'verticalAlign: middle, textOverflow: clip'));
    expect(closed.slice(0, 3)).toEqual([
      ['Text', 'Middle'],
      ['Vertical text & line breaks', 'Not set'],
      ['Overflow', 'Cut off at the edge'],
    ]);
    const row = screen.getByRole('group', {
      name: 'Text overflow',
      description: 'This setting has no effect here.',
    });
    expect(within(row).queryByRole('combobox')).toBeNull();
    press('Clear Text overflow');
    expect(titles()).not.toContain('Overflow');
    expect(document.activeElement?.textContent).toContain('Fill and border');
    press('Clear Vertical alignment');
    expect(doc()).toBe(source(item('list')));
  });
});

describe('a text of fragments', () => {
  const spans = (style = '') =>
    `{ type: text, spans: [ { text: a } ]${style === '' ? '' : `, style: { ${style} }`} }`;

  it('is not offered the overflow the engine cannot give it, and shows one it has', () => {
    open(spans());
    expect(options('Text overflow')).toEqual([
      'Let it stick out (not set)',
      'Let it stick out',
      'Cut off at the edge',
    ]);
    pick('Text overflow', 'clip');
    expect(doc()).toBe(source(spans('textOverflow: clip')));
  });

  it('shows the one it has', () => {
    open(spans('textOverflow: shrink'));
    expect(select('Text overflow').selectedOptions[0].textContent).toBe('Shrink to fit');
  });

  it('has hanging punctuation only while it is vertical', () => {
    open(spans());
    expect(rows()).not.toContain('Hanging punctuation');
    pick('Writing direction', 'vertical_rl');
    expect(rows()).toContain('Hanging punctuation');
  });
});

describe('the direction of a text', () => {
  it('has the rows of both where a place this Designer does not know may give it', () => {
    releaseCatalog(itemShape('text'), 'x-shojiku-style-below', {
      writingMode: [{ layers: ['later'], part: 'own' }],
    });
    open(item('text'));
    expect(rows()).toEqual(expect.arrayContaining([...VERTICAL, 'Hanging punctuation']));
  });

  it('says nothing of a circle where a place this Designer does not know may give it', () => {
    releaseCatalog(itemShape('text'), 'x-shojiku-style-below', {
      writingMode: [{ layers: ['later'], part: 'own' }],
    });
    open(item('text', '', 'mark: {}'));
    expect(screen.queryByText(/circle/i, { selector: 'div p' })).toBeNull();
  });

  it('says that a circle is not drawn while the text is vertical', () => {
    const note = () =>
      screen.queryByText(/circle/i, { selector: 'section *, div p' })?.textContent ?? null;
    open(item('text', '', 'mark: {}'));
    expect(note()).toBeNull();
    pick('Writing direction', 'vertical_rl');
    expect(note()).not.toBeNull();
  });

  it.each([
    ['text', ''],
    ['text', 'mark: ~'],
    ['page_number', ''],
    ['page_number', 'mark: {}'],
  ] as const)('says nothing of a circle on a %s with %j', (name, more) => {
    open(item(name, DOWN, more));
    expect(screen.queryByText(/circle/i)).toBeNull();
  });
});

describe('the ? of a section', () => {
  it.each([
    ['list', 'Text', /drawn on one line/],
    ['text', 'Overflow', /./],
    ['page_number', 'Overflow', /./],
    ['text', 'Opacity', /./],
  ] as const)('is there on a %s for %s', (name, section, words) => {
    open(item(name));
    press(`About ${section}`);
    expect(screen.getAllByText(words).length).toBeGreaterThan(0);
  });

  it.each(['Text', 'Vertical text & line breaks', 'Fill and border'])(
    'is not on a text for %s',
    (section) => {
      open(item('text'));
      expect(screen.queryByRole('button', { name: `About ${section}` })).toBeNull();
    },
  );
});
