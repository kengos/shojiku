// The styles of a table's rows (its header row, its body rows, its banded rows and a
// conditional rule), driven through PropertyPanel over a real editor: the rows of their
// keys, what each shows and writes, and what the closed sections and the list of rules
// say of them. Which keys each takes is the catalog's answer, so the case that depends
// on a new one changes the catalog as an engine release would.

import { surfaceKeys } from '@shojiku/designer-core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEditor } from '../editor/useEditor';
import type { DefaultsSection } from '../hooks/useDocViews';
import { I18nProvider } from '../i18n/context';
import { addCatalogKey, releaseCatalog, restoreCatalog } from '../testkit/catalogRelease';
import { flowDocument, ITEM } from '../testkit/entryTable/entry';
import { PropertyPanel } from './PropertyPanel';

afterEach(restoreCatalog);

const STYLES = `styles:
  loud: { fontWeight: bold, borderRadius: 4 }
defaults: { style: { lineHeight: 1.5 } }
`;
const NO_EFFECT = 'This setting has no effect here.';
const UNSHOWN = "This setting has a value that can't be shown or changed here.";
const SIDES = "Each side has its own border. This can't be changed here.";

/** The style of each place as the document has it, without its braces. */
interface Styles {
  readonly table?: string;
  readonly header?: string;
  readonly row?: string;
  readonly stripe?: string;
  readonly rule?: string;
  readonly headerNames?: string;
  readonly more?: string;
}

const braced = (...parts: readonly string[]) => `{ ${parts.filter(Boolean).join(', ')} }`;
const style = (key: string, body: string | undefined) => (body ? `${key}: { ${body} }` : '');

function source({ table, header, row, stripe, rule, headerNames, more = '' }: Styles) {
  const head = [headerNames ? `styleNames: [ ${headerNames} ]` : '', style('style', header)];
  const rules =
    rule === undefined
      ? ''
      : `conditionalStyles: [ ${braced('when: { key: late }', style('style', rule))} ]`;
  const rows = [style('style', row), style('alternateStyle', stripe), rules];
  return (
    STYLES +
    flowDocument(
      braced(
        'type: table',
        more,
        'data: { key: rows }',
        'columns: [ { label: A } ]',
        style('style', table),
        head.some(Boolean) ? `header: ${braced(...head)}` : '',
        rows.some(Boolean) ? `row: ${braced(...rows)}` : '',
      ),
    )
  );
}

interface PanelProps {
  readonly capabilities?: readonly string[];
  readonly onNavigateDefaults?: (section: DefaultsSection) => void;
}

function Harness({ text, ...props }: PanelProps & { readonly text: string }) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <PropertyPanel
        controller={editor}
        path={ITEM}
        fontFamilies={['noto-sans-jp']}
        floor={{ fontSize: 10 }}
        {...props}
      />
      <button type="button" onClick={editor.undo}>
        undo
      </button>
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

const PLACES = ['header', 'row', 'stripe', 'rule'] as const;
type Place = (typeof PLACES)[number];
const SECTION: Readonly<Record<Place, string>> = {
  header: 'table.headerBand',
  row: 'table.bodyBand',
  stripe: 'table.style',
  rule: 'table.conditions',
};
/** The table once the last key of a place's style is gone. */
const EMPTY: Readonly<Record<Place, Styles>> = {
  header: {},
  row: {},
  stripe: {},
  rule: { rule: '' },
};
/** The table with `body` as the style of `place`. */
const at = (place: Place, body = ''): Styles => ({ [place]: body });

const section = (id: string) => document.querySelector(`[data-section="${id}"]`) as HTMLElement;
const sectionIds = () =>
  Array.from(document.querySelectorAll('[data-section]'), (one) =>
    one.getAttribute('data-section'),
  );
const toggle = (id: string) => section(id).querySelector('h3 > button') as HTMLButtonElement;
/** What the section says closed, which this leaves it. */
function summary(id: string) {
  if (toggle(id).getAttribute('aria-expanded') === 'true') {
    fireEvent.click(toggle(id));
  }
  return document.getElementById(toggle(id).getAttribute('aria-describedby') ?? '')?.textContent;
}

const doc = () => screen.getByTestId('doc').textContent;
const press = (name: string | RegExp, root: HTMLElement = document.body) =>
  fireEvent.click(within(root).getByRole('button', { name }));

/** The decoration tab, every section closed but the first. */
function draw(styles: Styles, props: PanelProps = {}) {
  render(<Harness text={source(styles)} {...props} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
}

/** The place's section, open at its fields. */
function goTo(place: Place, more = true) {
  const button = toggle(SECTION[place]);
  if (button.getAttribute('aria-expanded') === 'false') {
    fireEvent.click(button);
  }
  const root = section(SECTION[place]);
  if (place === 'rule') {
    press(/^When late/, root);
  }
  const disclosure = within(root).queryByRole('button', { name: /^More settings/ });
  if (more && disclosure?.getAttribute('aria-expanded') === 'false') {
    fireEvent.click(disclosure);
  }
  return root;
}

function open(place: Place, styles: Styles | string = '', props: PanelProps = {}) {
  draw(typeof styles === 'string' ? at(place, styles) : styles, props);
  return goTo(place);
}

const rowOf = (root: HTMLElement, label: string) =>
  Array.from(root.querySelectorAll<HTMLElement>('[data-field-row]')).find(
    (row) => row.querySelector('[id$="-label"]')?.textContent === label,
  ) as HTMLElement;
const labels = (root: HTMLElement) =>
  Array.from(
    root.querySelectorAll('[data-field-row] [id$="-label"]'),
    (label) => label.textContent,
  );
/** The `?` of the rows that are named by their row. */
const helpOfRows = (root: HTMLElement) =>
  Array.from(root.querySelectorAll('[data-field-row] button[aria-label^="About "]'), (button) =>
    button.getAttribute('aria-label'),
  );
const field = (root: HTMLElement, name: string) =>
  within(root).getByRole('textbox', { name }) as HTMLInputElement;
const select = (root: HTMLElement, name: string) =>
  within(root).getByRole('combobox', { name }) as HTMLSelectElement;
const chosen = (control: HTMLSelectElement) => control.selectedOptions[0].textContent;
const pick = (control: HTMLElement, value: string) =>
  fireEvent.change(control, { target: { value } });
function type(root: HTMLElement, name: string, typed: string) {
  fireEvent.change(field(root, name), { target: { value: typed } });
  fireEvent.blur(field(root, name));
}

const USUAL = [
  'Font size',
  'Font family',
  'Weight',
  'Style',
  'Text alignment',
  'Line height',
  'Color',
  'Vertical alignment',
  'Background',
];

describe.each(PLACES)('the style of %s', (place) => {
  it('has a row for a key the engine added, a pick writes it and × removes it', () => {
    const keys = surfaceKeys({
      kind: 'tableStyle',
      place: place === 'stripe' ? 'alternateRow' : place,
    });
    addCatalogKey(['Style'], 'textGlow', {
      enum: ['none', 'soft'],
      'x-shojiku-inherited': false,
      'x-shojiku-initial': 'none',
    });
    takes(place, [...keys, 'textGlow']);
    const root = open(place);
    expect(chosen(select(root, 'textGlow'))).toBe('none (not set)');
    pick(select(root, 'textGlow'), 'soft');
    expect(doc()).toBe(source(at(place, 'textGlow: soft')));
    press('Clear textGlow', root);
    expect(doc()).toBe(source(EMPTY[place]));
  });

  it('writes what its fields take and nothing else, one undo step each', () => {
    const root = open(place);
    for (const invalid of ['abc', '0', '-1', '20000', 'auto']) {
      type(root, 'Font size', invalid);
    }
    type(root, 'Opacity', 'abc');
    expect(doc()).toBe(source(at(place)));
    type(root, 'Font size', '14');
    type(root, 'Opacity', '50');
    expect(doc()).toBe(source(at(place, 'fontSize: 14, opacity: 0.5')));
    press('undo');
    expect(doc()).toBe(source(at(place, 'fontSize: 14')));
    press('undo');
    expect(doc()).toBe(source(at(place)));
  });

  it('shows a value it cannot edit with ×, and a key without effect here', () => {
    const root = open(place, 'fontSize: "1zz", overflow: hidden');
    expect(within(rowOf(root, 'Font size')).getByText(UNSHOWN)).not.toBeNull();
    expect(labels(root)).toContain('Content overflow');
    expect(within(root).getByText(NO_EFFECT)).not.toBeNull();
    press('Clear Font size', root);
    press('Clear Content overflow', root);
    expect(doc()).toBe(source(at(place)));
    expect(labels(root)).not.toContain('Content overflow');
  });

  it('says what the opacity fades, and keeps the focus in the place after ×', () => {
    const root = open(place, 'opacity: 0.5');
    press('About Opacity', root);
    // That of the header row is of its text too.
    const faded =
      place === 'header'
        ? 'to the fill and the border, and to the text'
        : 'only to the fill and the border';
    expect(screen.getByText(new RegExp(`Applies ${faded}`))).not.toBeNull();
    press('Clear Opacity', root);
    expect(root.contains(document.activeElement)).toBe(true);
  });
});

/** Makes the catalog list `keys` for the rows of `place`. */
function takes(place: Place, keys: readonly string[]) {
  const key = { header: 'style', row: 'style', stripe: 'alternateStyle', rule: 'style' }[place];
  const shape = {
    header: 'TableHeaderSpec',
    row: 'RowSpec',
    stripe: 'RowSpec',
    rule: 'RowConditionalStyle',
  }[place];
  releaseCatalog([shape, 'properties', key], 'x-shojiku-style-keys', keys);
}

describe('the rows', () => {
  it('are the common keys at once, and the others under the headings of their sections', () => {
    draw({ rule: '' });
    for (const place of ['header', 'row', 'rule'] as const) {
      const root = goTo(place, false);
      expect(labels(root)).toEqual(USUAL);
      press('More settings', root);
      expect(labels(root)).toEqual([
        ...USUAL,
        'Letter spacing',
        ...(place === 'header' ? ['Underline & strikethrough'] : []),
        'Writing direction',
        'Line-break rules',
        'Punctuation spacing',
        'Hanging punctuation',
        ...(place === 'header' ? ['Text overflow'] : []),
        'Border width',
        'Border type',
        'Border color',
        'Corner radius',
        'Opacity',
      ]);
    }
  });

  it('of the banded rows leave the colour to the switch and its swatch', () => {
    draw({ stripe: 'backgroundColor: "#f6f8fa", fontStyle: italic' });
    expect(summary('table.style')).toBe('Banded · Banded rows: Italic');
    fireEvent.click(toggle('table.style'));
    press('More settings for banded rows (1 set)');
    expect(labels(section('table.style'))).toEqual([
      ...['Font size', 'Font family', 'Weight', 'Style', 'Text alignment', 'Line height', 'Color'],
      ...['Letter spacing', 'Vertical alignment', 'Writing direction', 'Line-break rules'],
      ...['Punctuation spacing', 'Hanging punctuation', 'Border width', 'Border type'],
      ...['Border color', 'Corner radius', 'Opacity', 'Hide header row'],
    ]);
    press('Band color');
    press('Clear Style');
    expect(doc()).toBe(source({ stripe: 'backgroundColor: "#f6f8fa"' }));
  });

  it.each([['""'], ['5'], ['{ a: 1 }']])(
    'have the colour %s, over which the switch is off',
    (colour) => {
      const root = open('stripe', `backgroundColor: ${colour}`);
      const banded = within(root).getByRole('checkbox', {
        name: 'Banded rows',
      }) as HTMLInputElement;
      expect(banded.checked).toBe(false);
      expect(within(rowOf(root, 'Background')).getByText(UNSHOWN)).not.toBeNull();
      press('Clear Background', root);
      expect(doc()).toBe(source({}));
      expect(labels(root)).not.toContain('Background');
    },
  );

  it('say that a vertical alignment passes over vertical text, where a cell can have that', () => {
    draw({ rule: '' });
    for (const place of ['row', 'stripe', 'rule'] as const) {
      const root = goTo(place);
      // No other row says it: of them only the opacity has such a `?`.
      expect(helpOfRows(root)).toEqual(['About Vertical alignment', 'About Opacity']);
      press('About Vertical alignment', root);
      expect(screen.getByText('It has no effect on text that runs vertically.')).not.toBeNull();
      fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' });
    }
    expect(
      within(goTo('header')).queryByRole('button', { name: 'About Vertical alignment' }),
    ).toBeNull();
  });
});

describe('the ? of a section', () => {
  it('is there beside a value without effect, while other rows have one', () => {
    draw({ header: 'overflow: hidden', row: 'textDecoration: underline' });
    for (const title of ['Header row format', 'Body row format']) {
      expect(screen.getByRole('button', { name: `About ${title}` })).not.toBeNull();
    }
  });
});

describe('what a row shows while its key is not set', () => {
  it.each(PLACES)(
    '%s writes the value it has anyway, and undo brings back what × removed',
    (place) => {
      const table = 'fontWeight: bold';
      const root = open(place, { table, ...EMPTY[place] });
      expect(chosen(select(root, 'Weight'))).toBe('Bold (not set)');
      pick(select(root, 'Weight'), 'bold');
      expect(doc()).toBe(source({ table, ...at(place, 'fontWeight: bold') }));
      press('Clear Weight', root);
      expect(doc()).toBe(source({ table, ...EMPTY[place] }));
      press('undo');
      expect(doc()).toBe(source({ table, ...at(place, 'fontWeight: bold') }));
    },
  );

  it('is what the place comes to, and the source line opens where that is from', () => {
    const onNavigateDefaults = vi.fn();
    draw(
      { table: 'fontSize: 12, textAlign: center', header: 'fontSize: 14', headerNames: 'loud' },
      { onNavigateDefaults },
    );
    const header = goTo('header');
    expect(field(header, 'Font size').value).toBe('14');
    expect(chosen(select(header, 'Weight'))).toBe('Bold (not set)');
    expect(chosen(select(header, 'Vertical alignment'))).toBe('Middle (not set)');
    expect(rowOf(header, 'Background').textContent).toContain('#ededed');
    const body = goTo('row');
    expect(field(body, 'Font size').placeholder).toBe('12');
    expect(rowOf(body, 'Font size').textContent).toContain("From the table's settings");
    expect(chosen(select(body, 'Text alignment'))).toBe('Center (not set)');
    expect(chosen(select(body, 'Weight'))).toBe('Regular (not set)');
    expect(field(body, 'Line height').placeholder).toBe('1.5');
    press(/^From document defaults/, rowOf(body, 'Line height'));
    expect(onNavigateDefaults).toHaveBeenLastCalledWith('defaults');
    press(/^From style "loud"/, rowOf(header, 'Weight'));
    expect(onNavigateDefaults).toHaveBeenLastCalledWith('styles');
  });

  it('is no border of the table, which its rows do not take', () => {
    draw({ table: 'borderWidth: 2, opacity: 0.5', rule: '' });
    for (const place of ['row', 'rule'] as const) {
      const root = goTo(place);
      expect(field(root, 'Border width').placeholder).toBe('0');
      expect(field(root, 'Opacity').placeholder).toBe('100');
    }
  });

  it('is for a rule what the body rows have, and not what the banded ones have', () => {
    const row = 'opacity: 0.5, borderWidth: { bottom: 1 }';
    const root = open('rule', { row, stripe: 'fontSize: 20, opacity: 0.25', rule: '' });
    expect(field(root, 'Opacity').placeholder).toBe('50');
    expect(rowOf(root, 'Opacity').textContent).toContain("From the body rows' settings");
    expect(field(root, 'Border width').placeholder).toBe('');
    expect(rowOf(root, 'Border width').textContent).toMatch(
      /side.*From the body rows|body rows.*side/i,
    );
    expect(field(root, 'Font size').placeholder).toBe('10');
    type(root, 'Border width', '0');
    expect(doc()).toBe(
      source({ row, stripe: 'fontSize: 20, opacity: 0.25', rule: 'borderWidth: 0' }),
    );
  });

  it('is opened from a rule too', () => {
    const onNavigateDefaults = vi.fn();
    const root = open('rule', '', { onNavigateDefaults });
    press(/^From document defaults/, rowOf(root, 'Line height'));
    expect(onNavigateDefaults).toHaveBeenLastCalledWith('defaults');
  });
});

describe('a border by side', () => {
  it('is said to be one in its row and in the closed section, and × removes it', () => {
    draw({ row: 'borderWidth: { bottom: 1 }' });
    expect(summary('table.bodyBand')).toBe('Border width (one per side)');
    const root = goTo('row');
    expect(rowOf(root, 'Border width').textContent).toContain(SIDES);
    press('Clear Border width', root);
    expect(doc()).toBe(source({}));
    expect(summary('table.bodyBand')).toBe('Not set');
  });

  it('leaves the other settings in the closed section, as any value that cannot be shown', () => {
    draw({
      header: 'fontSize: 9, fontWeight: bold, borderWidth: { bottom: 1 }',
      headerNames: 'loud',
      row: 'fontSize: "1zz", fontWeight: bold, borderWidth: { top: 1 }',
      stripe: 'fontWeight: bold, borderWidth: { bottom: 1 }',
    });
    expect(summary('table.headerBand')).toBe(
      '9pt · Bold · Border width (one per side) · Styles loud',
    );
    expect(summary('table.bodyBand')).toBe(
      "Bold · Font size (can't be shown here) · Border width (one per side)",
    );
    expect(summary('table.style')).toBe('Custom · Banded rows: Bold · Border width (one per side)');
  });
});

describe('an engine without some of the keys', () => {
  const ALL_BUT = [
    ...['table.style', 'table.row.conditionalStyles'],
    ...['style.verticalAlign', 'table.header.style.verticalAlign'],
  ];

  it('has no vertical alignment of a body row, and the one in the file with its value', () => {
    const top = 'verticalAlign: top';
    draw({ row: top, stripe: top, rule: top }, { capabilities: ALL_BUT });
    expect(summary('table.bodyBand')).toBe('Top');
    expect(labels(goTo('header', false))).toContain('Vertical alignment');
    for (const place of ['row', 'stripe', 'rule'] as const) {
      const root = goTo(place);
      const row = rowOf(root, 'Vertical alignment');
      expect(row.textContent).toContain(NO_EFFECT);
      expect(within(row).queryByRole('combobox')).toBeNull();
      press('Clear Vertical alignment', root);
      expect(labels(root)).not.toContain('Vertical alignment');
    }
    expect(doc()).toBe(source({ rule: '' }));
  });

  it.each(PLACES)(
    'has no row in %s for a key that is not set and that it does not list',
    (place) => {
      const capabilities = ['table.style', 'table.row.conditionalStyles', 'style.opacity'];
      const root = open(place, EMPTY[place], { capabilities });
      expect(labels(root)).toContain('Opacity');
      for (const label of ['Weight', 'Style', 'Background']) {
        expect(labels(root)).not.toContain(label);
      }
    },
  );

  const OLD = { capabilities: [] };

  it('has no section for a style of a table’s rows it does not take', () => {
    draw({}, OLD);
    expect(sectionIds()).toEqual(['table.styleNames']);
  });

  it('shows each value the file has with ×, without an effect, and then no section', () => {
    draw(
      {
        header: 'color: "#ff0000"',
        row: 'fontSize: 9, opacity: 0.5',
        stripe: 'backgroundColor: "#00ff00"',
      },
      OLD,
    );
    expect(sectionIds()).toEqual([
      'table.style',
      'table.headerBand',
      'table.bodyBand',
      'table.styleNames',
    ]);
    expect(summary('table.style')).toBe('Banded rows: Fill #00ff00');
    expect(summary('table.headerBand')).toBe('Text #ff0000');
    expect(summary('table.bodyBand')).toBe('9pt · Opacity 50%');
    for (const title of ['Table style', 'Header row format', 'Body row format']) {
      expect(screen.queryByRole('button', { name: `About ${title}` })).toBeNull();
    }
    press('Clear Font size', goTo('row'));
    expect(screen.queryByRole('button', { name: 'Named styles' })).toBeNull();
    press('Clear Opacity', section('table.bodyBand'));
    expect(document.activeElement?.textContent).toMatch(/^Named styles/);
    press('Clear Color', goTo('header'));
    expect(document.activeElement?.textContent).toMatch(/^Named styles/);
    press('Clear Background', goTo('stripe'));
    expect(document.activeElement?.textContent).toMatch(/^Named styles/);
    expect(doc()).toBe(source({}));
    expect(sectionIds()).toEqual(['table.styleNames']);
  });

  it('moves the focus to the section that takes the place of one that goes', () => {
    draw(
      {
        table: 'fontSize: 9',
        header: 'color: "#ff0000"',
        row: 'fontSize: 9',
        stripe: 'fontStyle: italic',
      },
      OLD,
    );
    expect(sectionIds()).toEqual([
      'table.style',
      'table.text',
      'table.headerBand',
      'table.bodyBand',
      'table.styleNames',
    ]);
    press('Clear Color', goTo('header'));
    expect(document.activeElement).toBe(toggle('table.bodyBand'));
  });

  it('names no style closed that is not there open', () => {
    draw({ header: 'fontSize: 9', headerNames: 'loud' }, OLD);
    expect(summary('table.headerBand')).toBe('9pt');
    expect(within(goTo('header')).queryByRole('button', { name: /^Named styles/ })).toBeNull();
  });

  it('offers nothing in a rule that writes a style it does not take', () => {
    draw({ rule: 'fontWeight: bold' }, { capabilities: ['table.row.conditionalStyles'] });
    const root = goTo('rule');
    expect(root.textContent).toContain('Field to check');
    expect(root.textContent).toContain('When the value is');
    expect(labels(root)).toEqual(['Weight']);
    expect(
      within(root).queryByRole('button', { name: 'Red background, dark red text' }),
    ).toBeNull();
    expect(within(root).queryByRole('button', { name: /^Named styles/ })).toBeNull();
    press('Clear Weight', root);
    expect(doc()).toBe(source({ rule: '' }));
    expect(labels(root)).toEqual([]);
    expect(document.activeElement).toBe(within(root).getByRole('button', { name: '‹ All rules' }));
  });

  it('names no style of a rule in the list that the rule does not show', () => {
    const named = source({ rule: 'fontSize: 9' }).replace('late }', 'late }, styleNames: [ loud ]');
    const { unmount } = render(<Harness text={named} />);
    const list = () => {
      fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
      // What is open stays open on the next panel.
      if (toggle('table.conditions').getAttribute('aria-expanded') === 'false') {
        fireEvent.click(toggle('table.conditions'));
      }
      return section('table.conditions').querySelector('li')?.textContent;
    };
    expect(list()).toContain('9ptNamed style ×1');
    unmount();
    render(<Harness text={named} capabilities={['table.row.conditionalStyles']} />);
    expect(list()).toContain('9pt');
    expect(list()).not.toContain('Named style');
  });
});
