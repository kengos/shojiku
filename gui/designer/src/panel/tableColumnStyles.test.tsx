// The styles of a table's columns, by what their cells hold, and of a header group, driven
// through PropertyPanel over a real editor: the rows of their keys, what each shows and
// writes, and what the `?` of a row says. Which keys each takes, and which of its parts
// reads one, is the catalog's answer, so the cases that depend on a new one change the
// catalog as an engine release would.

import { type StyleSurface, surfaceKeys } from '@shojiku/designer-core';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEditor } from '../editor/useEditor';
import type { DefaultsSection } from '../hooks/useDocViews';
import { I18nProvider } from '../i18n/context';
import { addCatalogKey, releaseCatalog, restoreCatalog } from '../testkit/catalogRelease';
import { flowDocument, ITEM } from '../testkit/entryTable/entry';
import { PropertyPanel } from './PropertyPanel';

afterEach(restoreCatalog);

const NO_EFFECT = 'This setting has no effect here.';
const UNSHOWN = "This setting has a value that can't be shown or changed here.";
const SIDES = "Each side has its own border. This can't be changed here.";

const PLACES = ['text', 'cell', 'qr_code', 'image', 'group'] as const;
type Place = (typeof PLACES)[number];
const PATH = (place: Place) => `${ITEM}.${place === 'group' ? 'headerGroups' : 'columns'}[0]`;
const SURFACE = (place: Place): StyleSurface =>
  place === 'group'
    ? { kind: 'tableStyle', place: 'group' }
    : { kind: 'columnStyle', content: place };
/** What makes a column hold what it holds. */
const CONTENT: Readonly<Record<Place, string>> = {
  text: 'label: A, data: { key: a }',
  cell: 'label: A, cell: { items: [] }',
  qr_code: 'label: A, type: qr_code, data: { key: a }',
  image: 'label: A, type: image, data: { key: a }',
  group: 'label: G, span: 1',
};

/** The document of a table with `style` on the column or the group of `place`, as YAML
 * without its braces, and `table` beside it. */
function source(place: Place, style = '', { table = '', names = '' } = {}) {
  const more = [style && `style: { ${style} }`, names && `styleNames: [ ${names} ]`];
  const entry = `{ ${[CONTENT[place], ...more].filter(Boolean).join(', ')} }`;
  const lists =
    place === 'group'
      ? `headerGroups: [ ${entry} ], columns: [ { label: A } ]`
      : `columns: [ ${entry} ]`;
  return `styles:\n  loud: { fontWeight: bold, backgroundColor: "#00ff00" }\n${flowDocument(
    `{ ${['type: table', table, 'data: { key: rows }', lists].filter(Boolean).join(', ')} }`,
  )}`;
}

interface PanelProps {
  readonly capabilities?: readonly string[];
  readonly onNavigateDefaults?: (section: DefaultsSection) => void;
}

function Harness({
  text,
  path,
  ...props
}: PanelProps & { readonly text: string; readonly path: string }) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <PropertyPanel
        controller={editor}
        path={path}
        fontFamilies={['noto-sans-jp']}
        floor={{ fontSize: 11 }}
        {...props}
      />
      <button type="button" onClick={editor.undo}>
        undo
      </button>
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

const panel = () => screen.getByRole('complementary');
const doc = () => screen.getByTestId('doc').textContent;
const press = (name: string | RegExp, root: HTMLElement = document.body) =>
  fireEvent.click(within(root).getByRole('button', { name }));
const more = () => within(panel()).queryByRole('button', { name: /^More settings/ });

/** The form of `place`, with every row in view. */
function open(
  place: Place,
  style = '',
  { capabilities, onNavigateDefaults, ...rest }: PanelProps & Parameters<typeof source>[2] = {},
) {
  render(
    <Harness
      text={source(place, style, rest)}
      path={PATH(place)}
      capabilities={capabilities}
      onNavigateDefaults={onNavigateDefaults}
    />,
  );
  const disclosure = more();
  if (disclosure?.getAttribute('aria-expanded') === 'false') {
    fireEvent.click(disclosure);
  }
}

const rowOf = (label: string) =>
  Array.from(panel().querySelectorAll<HTMLElement>('[data-field-row]')).find(
    (row) => row.querySelector('[id$="-label"]')?.textContent === label,
  ) as HTMLElement;
const labels = () =>
  Array.from(
    panel().querySelectorAll('[data-field-row] [id$="-label"]'),
    (label) => label.textContent,
  );
const field = (name: string) => within(panel()).getByRole('textbox', { name }) as HTMLInputElement;
const select = (name: string) =>
  within(panel()).getByRole('combobox', { name }) as HTMLSelectElement;
const chosen = (name: string) => select(name).selectedOptions[0].textContent;
const pick = (name: string, value: string) => fireEvent.change(select(name), { target: { value } });
function type(name: string, typed: string) {
  fireEvent.change(field(name), { target: { value: typed } });
  fireEvent.blur(field(name));
}
/** What the `?` of the row says, by line; `null` for a row without one. */
function help(label: string): readonly string[] | null {
  const button = within(rowOf(label)).queryByRole('button', { name: `About ${label}` });
  if (button === null) {
    return null;
  }
  fireEvent.click(button);
  const said = document.getElementById(
    button.getAttribute('aria-controls') ?? '',
  )?.lastElementChild;
  const lines = (said?.textContent ?? '').split('\n');
  fireEvent.click(button);
  return lines;
}

/** Makes the catalog list `keys` for the style of `place`. */
function takes(place: Place, keys: readonly string[]) {
  const node: Readonly<Record<Place, readonly string[]>> = {
    text: ['Column', 'properties', 'style'],
    cell: ['Column', 'properties', 'cell'],
    qr_code: ['Column', 'properties', 'type', 'x-shojiku-style-when', 'qr_code'],
    image: ['Column', 'properties', 'type', 'x-shojiku-style-when', 'image'],
    group: ['HeaderGroup', 'properties', 'style'],
  };
  releaseCatalog(node[place], 'x-shojiku-style-keys', keys);
}

describe.each(PLACES)('the style of %s', (place) => {
  it('is under a heading that says what it is the style of', () => {
    open(place);
    const name = place === 'group' ? 'Group format' : 'Column style';
    expect(within(panel()).getByRole('heading', { name })).not.toBeNull();
  });

  it('has a row for a key the engine added, a pick writes it and × removes it', () => {
    const keys = surfaceKeys(SURFACE(place));
    addCatalogKey(['Style'], 'textGlow', {
      enum: ['none', 'soft'],
      'x-shojiku-inherited': false,
      'x-shojiku-initial': 'none',
    });
    takes(place, [...keys, 'textGlow']);
    open(place);
    expect(chosen('textGlow')).toBe('none (not set)');
    pick('textGlow', 'soft');
    expect(doc()).toBe(source(place, 'textGlow: soft'));
    press('Clear textGlow');
    expect(doc()).toBe(source(place));
  });

  it('writes what is picked, also where that is the value it has anyway, one undo step each', () => {
    open(place);
    pick('Text alignment', 'left');
    pick('Vertical alignment', 'top');
    expect(doc()).toBe(source(place, 'textAlign: left, verticalAlign: top'));
    press('undo');
    expect(doc()).toBe(source(place, 'textAlign: left'));
    press('undo');
    expect(doc()).toBe(source(place));
    pick('Text alignment', 'left');
    press('Clear Text alignment');
    press('undo');
    expect(doc()).toBe(source(place, 'textAlign: left'));
  });

  it('shows a value it cannot edit with ×, and a key without effect here', () => {
    open(place, 'textAlign: [ 1 ], overflow: hidden');
    expect(within(rowOf('Text alignment')).getByText(UNSHOWN)).not.toBeNull();
    expect(within(rowOf('Content overflow')).getByText(NO_EFFECT)).not.toBeNull();
    press('Clear Text alignment');
    expect(document.activeElement).toBe(select('Text alignment'));
    press('Clear Content overflow');
    expect(panel().contains(document.activeElement)).toBe(true);
    expect(doc()).toBe(source(place));
    expect(labels()).not.toContain('Content overflow');
  });
});

it.each(['text', 'cell', 'group'] as const)(
  'a size of %s that the engine refuses is not written',
  (place) => {
    open(place);
    for (const invalid of ['abc', '0', '-1', '20000', 'auto']) {
      type('Font size', invalid);
    }
    expect(doc()).toBe(source(place));
    type('Font size', '4.0625');
    press('Increase Font size');
    expect(doc()).toBe(source(place, 'fontSize: 5.0625'));
  },
);

it.each(['text', 'qr_code', 'image', 'group'] as const)(
  'a border by side of %s is said to be one',
  (place) => {
    open(place, 'borderWidth: { bottom: 1 }');
    expect(rowOf('Border width').textContent).toContain(SIDES);
    press('Clear Border width');
    type('Opacity', 'abc');
    type('Opacity', '50');
    expect(doc()).toBe(source(place, 'opacity: 0.5'));
  },
);

describe('the rows', () => {
  it.each(['text', 'cell', 'group'] as const)(
    'of %s are two more where its text is vertical',
    (place) => {
      const waiting = ['Character orientation', 'Horizontal in vertical'];
      open(place);
      expect(labels().filter((label) => waiting.includes(label ?? ''))).toEqual([]);
      cleanup();
      open(place, '', { table: 'style: { writingMode: vertical_rl }' });
      expect(labels().filter((label) => waiting.includes(label ?? ''))).toEqual(waiting);
    },
  );

  it.each(['text', 'cell', 'group'] as const)(
    'of %s have the fonts and the size of the host',
    (place) => {
      open(place);
      const list = within(panel()).getByLabelText('Font family').getAttribute('list') ?? '';
      const fonts = document.getElementById(list)?.querySelectorAll('option') ?? [];
      expect(Array.from(fonts, ({ value }) => value)).toEqual(['noto-sans-jp']);
      expect(field('Font size').placeholder).toBe('11');
    },
  );

  const TEXT = [
    ...['Font size', 'Font family', 'Weight', 'Style', 'Text alignment', 'Line height', 'Color'],
    'Vertical alignment',
  ];
  const TYPESETTING = [
    ...['Writing direction', 'Line-break rules', 'Punctuation spacing', 'Hanging punctuation'],
  ];
  const BOX = ['Border width', 'Border type', 'Border color', 'Corner radius', 'Opacity'];
  const WHOLE = [
    ...[...TEXT, 'Background', 'Letter spacing', 'Underline & strikethrough'],
    ...[...TYPESETTING, 'Text overflow', ...BOX],
  ];
  const DRAWN = ['Text alignment', 'Vertical alignment', 'Background', ...BOX];

  it.each([
    ['text', WHOLE, 9],
    ['group', WHOLE, 9],
    // What a cell holds has a fill and a border of its own, and its own opacity.
    ['cell', [...TEXT, 'Letter spacing', ...TYPESETTING], 8],
    ['qr_code', DRAWN, 3],
    ['image', DRAWN, 3],
  ] as const)('of %s are those the engine takes, the common ones at once', (place, all, usual) => {
    open(place);
    expect(labels()).toEqual(all);
    press('More settings');
    expect(labels()).toEqual(all.slice(0, usual));
  });

  it.each([
    ['cell', 'backgroundColor: "#ff0000"', 'Background', '#ff0000'],
    ['qr_code', 'fontSize: 12', 'Font size', '12pt'],
    ['image', 'fontWeight: bold', 'Weight', 'Bold'],
  ] as const)('of %s show %s, which has no effect, with ×', (place, style, label, words) => {
    open(place, style);
    expect(rowOf(label).textContent).toContain(words);
    expect(rowOf(label).textContent).toContain(NO_EFFECT);
    press(`Clear ${label}`);
    expect(doc()).toBe(source(place));
    expect(labels()).not.toContain(label);
  });

  it('follow the column when what it holds is changed', () => {
    open('text', 'fontWeight: bold');
    expect(chosen('Weight')).toBe('Bold');
    press('Column type');
    fireEvent.click(screen.getByRole('option', { name: 'QR code' }));
    expect(rowOf('Weight').textContent).toContain(NO_EFFECT);
    expect(rowOf('Font size')).toBeUndefined();
  });
});

describe('what a row shows while its key is not set', () => {
  const TABLE =
    'style: { fontSize: 12 }, header: { style: { textAlign: center, fontSize: 14 } }, row: { style: { textAlign: right, fontWeight: bold } }';

  it.each([
    ['text', 'Right (not set)', "From the body rows' settings"],
    ['cell', 'Right (not set)', "From the body rows' settings"],
    ['qr_code', 'Center (not set)', "From the header row's settings"],
    ['image', 'Center (not set)', "From the header row's settings"],
    ['group', 'Left (not set)', undefined],
  ] as const)('is of %s the alignment %s', (place, shown, from) => {
    open(place, '', { table: TABLE });
    expect(chosen('Text alignment')).toBe(shown);
    const line = within(rowOf('Text alignment')).queryByText(/^From /);
    expect(line?.textContent).toBe(from);
  });

  it('is of a column of text the body rows’ and the table’s', () => {
    open('text', '', { table: TABLE });
    expect(field('Font size').placeholder).toBe('12');
    expect(rowOf('Font size').textContent).toContain("From the table's settings");
    expect(chosen('Weight')).toBe('Bold (not set)');
  });

  it('is of a header group the table’s, and the gray of its row', () => {
    open('group', '', { table: TABLE });
    expect(field('Font size').placeholder).toBe('12');
    expect(chosen('Weight')).toBe('Regular (not set)');
    expect(rowOf('Background').textContent).toContain('#ededed');
  });

  it.each(['text', 'group'] as const)('opens from %s the style it is from', (place) => {
    const onNavigateDefaults = vi.fn();
    open(place, '', { names: 'loud', onNavigateDefaults });
    expect(chosen('Weight')).toBe('Bold (not set)');
    press(/^From style "loud"/, rowOf('Weight'));
    expect(onNavigateDefaults).toHaveBeenLastCalledWith('styles');
  });
});

describe('the `?` of a row', () => {
  const VERTICAL = 'It has no effect on text that runs vertically.';
  const LABEL = 'Applies to this column’s header label only.';
  const ALIGNED =
    'header: { style: { textAlign: center, verticalAlign: top } }, row: { style: { textAlign: right } }';

  it('says what the label becomes where the cells show another value', () => {
    open('text', '', { table: ALIGNED });
    expect(help('Text alignment')).toEqual(['The column label becomes "Center".']);
    expect(help('Vertical alignment')).toEqual([VERTICAL, 'The column label becomes "Top".']);
    pick('Text alignment', 'right');
    expect(help('Text alignment')).toBeNull();
  });

  it('says nothing of the label where it is aligned the same', () => {
    open('text');
    expect(help('Text alignment')).toBeNull();
    expect(help('Vertical alignment')).toEqual([VERTICAL]);
  });

  it.each(['', 'textAlign: right, verticalAlign: top'])(
    'says of an alignment that only the label reads that it is for the label ("%s")',
    (style) => {
      for (const place of ['qr_code', 'image'] as const) {
        open(place, style, { table: ALIGNED });
        expect(help('Text alignment')).toEqual([LABEL]);
        expect(help('Vertical alignment')).toEqual([LABEL, VERTICAL]);
        cleanup();
      }
    },
  );

  it('says both of a column of cells, whose content aligns itself up and down', () => {
    open('cell', '', { table: ALIGNED });
    expect(help('Text alignment')).toEqual(['The column label becomes "Center".']);
    expect(help('Vertical alignment')).toEqual([LABEL, VERTICAL]);
    expect(help('Font size')).toBeNull();
  });

  it('follows the catalog, whatever the key', () => {
    const below = { textAlign: [{ part: 'body', layers: ['row'] }] };
    releaseCatalog(
      ['Column', 'properties', 'type', 'x-shojiku-style-when', 'image'],
      'x-shojiku-style-below',
      { ...below, backgroundColor: [{ part: 'label', layers: ['header'] }] },
    );
    open('image');
    expect(help('Text alignment')).toBeNull();
    expect(help('Background')).toEqual([LABEL]);
  });

  it.each([
    ['text', 'Applies to the fill and the border, and to the text or the image.'],
    ['image', 'Applies to the fill and the border, and to the text or the image.'],
    ['group', 'Applies to the fill and the border, and to the text or the image.'],
    ['qr_code', 'Applies only to the fill and the border, not to what is inside.'],
  ] as const)('says what the opacity of %s fades', (place, fades) => {
    open(place);
    expect(help('Opacity')).toEqual([`100% is fully opaque, 0% invisible. ${fades}`]);
  });

  it('has none at the alignment of a header group', () => {
    open('group', '', { table: ALIGNED });
    expect(help('Text alignment')).toBeNull();
    expect(help('Vertical alignment')).toBeNull();
  });
});

describe('the note under the rows of a column', () => {
  it.each([
    [
      'text',
      'Applies to this column’s body cells. Its alignment also wins over the header row for this column’s own label.',
    ],
    [
      'cell',
      'Applies to what is placed in this column’s cells. Text alignment also applies to this column’s header label.',
    ],
    ['qr_code', 'QR codes and images are drawn centred in the cell.'],
    ['image', 'QR codes and images are drawn centred in the cell.'],
  ] as const)('of %s', (place, note) => {
    open(place);
    expect(within(panel()).getByText(note)).not.toBeNull();
  });
});

describe('an engine without some of the keys', () => {
  const HEADER = 'table.header.style.verticalAlign';
  const FILL = 'table.headerGroups.style.fill';
  const BORDER = ['style.border', 'style.backgroundColor', 'style.borderRadius'];

  it.each([
    ['text', ['Weight', 'Style', 'Background']],
    ['cell', ['Weight', 'Style']],
    ['qr_code', ['Background']],
    ['image', ['Background']],
    ['group', ['Weight', 'Style', 'Background']],
  ] as const)(
    'has no row of %s for a key that is not set and that it does not list',
    (place, gone) => {
      const capabilities = ['table.style', FILL, 'style.opacity', 'style.letterSpacing'];
      open(place, '', { capabilities });
      expect(labels()).toContain(place === 'cell' ? 'Letter spacing' : 'Opacity');
      for (const label of gone) {
        expect(labels()).not.toContain(label);
      }
    },
  );

  it('has a vertical alignment where the engine reads one', () => {
    const top = 'verticalAlign: top';
    for (const place of PLACES) {
      const capabilities = ['table.style', 'style.verticalAlign'];
      open(place, top, { capabilities });
      // The body cells of a column of text have read it all along.
      const taken = place === 'text';
      const row = rowOf('Vertical alignment');
      expect(within(row).queryByRole('combobox') !== null).toBe(taken);
      expect(row.textContent?.includes(NO_EFFECT)).toBe(!taken);
      cleanup();
    }
  });

  it('shows no vertical alignment of the body rows that the cells do not read', () => {
    const table = 'row: { style: { verticalAlign: top } }, style: { verticalAlign: bottom }';
    open('text', '', { table, capabilities: ['table.style', 'style.verticalAlign', HEADER] });
    expect(chosen('Vertical alignment')).toBe('Middle (not set)');
  });

  it('has the text of a header group but no fill and no border it does not paint', () => {
    const capabilities = ['table.style', 'style.fontWeight', ...BORDER];
    open('group', 'fontSize: 9, backgroundColor: "#ff0000"', { capabilities });
    expect(field('Font size').value).toBe('9');
    expect(labels()).not.toContain('Border width');
    expect(rowOf('Background').textContent).toContain(NO_EFFECT);
    cleanup();
    open('group', 'fontSize: 9', { capabilities: [...capabilities, FILL] });
    expect(labels()).toEqual(expect.arrayContaining(['Background', 'Border width']));
    expect(within(panel()).getByRole('button', { name: /^Named styles/ })).not.toBeNull();
  });

  it('has of a column what it has had from the start', () => {
    open('text', '', { capabilities: [] });
    expect(labels()).toEqual(expect.arrayContaining(['Font size', 'Text alignment', 'Color']));
    expect(labels()).not.toContain('Weight');
  });

  it('has no format of a header group, but for what the file sets, and then none', () => {
    open('group', 'fontSize: 9, opacity: 0.5', { names: 'loud', capabilities: [] });
    expect(labels()).toEqual(['Font size', 'Opacity']);
    expect(screen.getAllByText(NO_EFFECT)).toHaveLength(2);
    expect(within(panel()).queryByRole('button', { name: /^Named styles/ })).toBeNull();
    press('Clear Font size');
    press('Clear Opacity');
    expect(doc()).toBe(source('group', '', { names: 'loud' }));
    expect(screen.queryByRole('heading', { name: 'Group format' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove this group' }));
  });
});

it.each(['"group"', '7', '[ x ]', '~'])('a style of %s is read as none', (written) => {
  for (const place of ['text', 'group'] as const) {
    const text = source(place, 'fontSize: 9').replace('{ fontSize: 9 }', written);
    render(<Harness text={text} path={PATH(place)} />);
    expect(field('Font size').value).toBe('');
    expect(doc()).toBe(text);
    cleanup();
  }
});
