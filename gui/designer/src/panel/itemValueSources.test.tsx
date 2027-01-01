// What the decoration tab of an item says about the keys the item does not set,
// driven through PropertyPanel over a REAL editor: each field shows the value the
// item renders with and, under it, the place in the document that made it. One
// document for each place, and one where the engine's own values are left.

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { swatchLabel } from '../testkit/swatchLabel';
import { buildStyleFloor } from './engineDefaults';
import { PropertyPanel } from './PropertyPanel';

const FIRST = 'sections.body.items[0]';

interface Opened {
  readonly path?: string;
  readonly onSource?: (section: string) => void;
}

function Panel({ text, path = FIRST, onSource }: Opened & { readonly text: string }) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <PropertyPanel
        controller={editor}
        path={path}
        floor={buildStyleFloor('biz-udp-gothic')}
        fontFamilies={['biz-udp-gothic', 'noto-sans-jp']}
        onNavigateDefaults={onSource}
      />
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

/** The decoration tab of an item, every section in it unfolded. */
function open(text: string, at: Opened = {}) {
  const { container } = render(<Panel text={text} {...at} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
  for (const toggle of container.querySelectorAll('h3 button[aria-expanded="false"]')) {
    fireEvent.click(toggle);
  }
}

function doc(item: string, rest = ''): string {
  return `${rest}sections:\n  body:\n    type: flow\n    items:\n      - ${item}\n`;
}

const file = () => screen.getByTestId('doc').textContent ?? '';

/** What a screen reader says of a control, or of the group it is in, after its
 * name; `null` for nothing. */
function described(control: Element): string | null {
  const id = control.closest('[aria-describedby]')?.getAttribute('aria-describedby') ?? null;
  return id === null
    ? null
    : Array.from(
        document.getElementById(id)?.querySelectorAll('p') ?? [],
        (line) => line.textContent,
      ).join(' | ');
}

/** A field's own value, what it shows while that is empty, and its description. */
function field(label: string): readonly (string | null)[] {
  const control = screen.getByLabelText(label, { selector: 'input, select' });
  const empty =
    control instanceof HTMLSelectElement
      ? control.options[0].textContent
      : (control as HTMLInputElement).placeholder;
  return [(control as HTMLInputElement).value, empty, described(control)];
}

/** A colour of the palette in words, then as written. */
const named = (hex: string) => `${swatchLabel(hex)}${hex}`;
const swatch = (label: string) => {
  const button = screen.getByRole('button', { name: label });
  return [button.parentElement?.parentElement?.textContent, described(button)];
};
const box = (name: string) => screen.getByRole('checkbox', { name }) as HTMLInputElement;

const PROPERTIES = [
  'fontFamily: noto-sans-jp',
  'fontSize: 12',
  'fontWeight: bold',
  'fontStyle: italic',
  'textAlign: center',
  'lineHeight: 1.6',
  "color: '#b91c1c'",
  'letterSpacing: 2',
  'writingMode: vertical_rl',
  'textOrientation: upright',
  'textCombineUpright: { digits: 3 }',
  'lineBreak: strict',
  'textSpacingTrim: trim_start',
  'hangingPunctuation: allow_end',
].join(', ');

/** The keys that pass from a container to its items, as a text shows them. */
const INHERITED: readonly (readonly [string, string])[] = [
  ['Font family', 'noto-sans-jp'],
  ['Font size', '12'],
  ['Line height', '1.6'],
  ['Letter spacing', '2'],
  ['Weight', 'Bold (not set)'],
  ['Style', 'Italic (not set)'],
  ['Text alignment', 'Center (not set)'],
  ['Writing direction', 'Vertical (not set)'],
  ['Character orientation', 'All upright (not set)'],
  ['Horizontal in vertical', 'Up to 3 digits (not set)'],
  ['Line-break rules', 'Strict (not set)'],
  ['Punctuation spacing', 'Also trim an opening bracket at line start (not set)'],
  ['Hanging punctuation', 'Only when it would wrap (not set)'],
];
/** The fields that show the value as a placeholder, which not every screen
 * reader reads, so their description starts with it. */
const TYPED = new Set(['Font family', 'Font size', 'Line height', 'Letter spacing', 'Opacity']);

function expectFields(rows: readonly (readonly [string, string])[], source: string) {
  for (const [label, shown] of rows) {
    const said = TYPED.has(label) ? `Value when not set: ${shown} | ${source}` : source;
    expect([label, ...field(label)]).toEqual([label, '', shown, said]);
  }
}

describe('a text shows where the values it does not set come from', () => {
  it('a named style', () => {
    const more =
      'textDecoration: underline line_through, verticalAlign: middle, textOverflow: shrink, opacity: 0.5, backgroundColor: "#eeeeee"';
    open(
      doc(
        '{ type: text, text: a, styleNames: [Heading] }',
        `styles:\n  Heading: { ${PROPERTIES}, ${more} }\n`,
      ),
    );
    const source = 'From style "Heading"';
    expectFields(
      [
        ...INHERITED,
        ['Vertical alignment', 'Middle (not set)'],
        ['Text overflow', 'Shrink to fit (not set)'],
        ['Opacity', '50'],
      ],
      source,
    );
    expect(swatch('Color')).toEqual([named('#b91c1c'), source]);
    expect(swatch('Background')).toEqual(['#eeeeee', source]);
    expect([box('Underline').checked, box('Strikethrough').checked]).toEqual([true, true]);
    expect([described(box('Underline')), described(box('Strikethrough'))]).toEqual([
      source,
      source,
    ]);
    expect(screen.queryByText(/Effective/)).toBeNull();
  });

  it.each([
    [
      'the container it sits in',
      doc(`{ type: container, style: { ${PROPERTIES} }, items: [{ type: text, text: a }] }`),
      `${FIRST}.items[0]`,
      'Inherited from the level above',
    ],
    [
      'the table a cell belongs to',
      doc(
        `{ type: table, style: { ${PROPERTIES} }, data: { key: rows }, columns: [{ label: A, cell: { items: [{ type: text, text: a }] } }] }`,
      ),
      `${FIRST}.columns[0].cell.items[0]`,
      'Inherited from the level above',
    ],
    [
      'the document defaults',
      doc('{ type: text, text: a }', `defaults:\n  style: { ${PROPERTIES} }\n`),
      FIRST,
      'From document defaults',
    ],
  ])('%s', (_, text, path, source) => {
    open(text, { path });
    expectFields(INHERITED, source);
    expect(swatch('Color')).toEqual([named('#b91c1c'), source]);
  });

  it('none, where the value is the engine’s own', () => {
    open(doc('{ type: text, text: a }'));
    const states = (labels: readonly string[]) =>
      labels.map((label) => [label, ...field(label).slice(1)]);
    expect(
      states(['Font family', 'Font size', 'Line height', 'Letter spacing', 'Opacity']),
    ).toEqual([
      ['Font family', 'biz-udp-gothic', 'Value when not set: biz-udp-gothic'],
      ['Font size', '10', 'Value when not set: 10'],
      ['Line height', '1.4', 'Value when not set: 1.4'],
      ['Letter spacing', '0', 'Value when not set: 0'],
      ['Opacity', '100', 'Value when not set: 100'],
    ]);
    expect(
      states([
        'Weight',
        'Style',
        'Text alignment',
        'Vertical alignment',
        'Text overflow',
        'Writing direction',
        'Line-break rules',
        'Punctuation spacing',
        'Hanging punctuation',
      ]),
    ).toEqual([
      ['Weight', 'Regular (not set)', null],
      ['Style', 'Upright (not set)', null],
      ['Text alignment', 'Left (not set)', null],
      ['Vertical alignment', 'Top (not set)', null],
      ['Text overflow', 'Let it stick out (not set)', null],
      ['Writing direction', 'Horizontal (not set)', null],
      ['Line-break rules', 'Standard (not set)', null],
      ['Punctuation spacing', "Don't trim (not set)", null],
      ['Hanging punctuation', 'Off (not set)', null],
    ]);
    // A swatch and a checkbox look the same with that value written out, but for
    // the button that removes it.
    expect(swatch('Color')).toEqual([named('#000000'), null]);
    expect([described(box('Underline')), described(box('Strikethrough'))]).toEqual([null, null]);
    expect(screen.queryAllByRole('button', { name: /^Clear / })).toEqual([]);
    // No fill is no value: the swatch says so itself.
    expect(swatch('Background')).toEqual(['Not set', null]);
    expect(screen.queryByText(/^(Effective|From|Inherited)/)).toBeNull();
  });

  it('none, under a value the item sets', () => {
    const own = `${PROPERTIES}, textDecoration: none, opacity: 1`;
    open(
      doc(
        `{ type: text, text: a, styleNames: [s], style: { ${own} } }`,
        'styles:\n  s: { fontSize: 20, color: "#000000", textDecoration: underline, opacity: 0.5 }\n',
      ),
    );
    expect(field('Font size')).toEqual(['12', '20', null]);
    expect(field('Opacity')).toEqual(['100', '50', null]);
    expect(field('Weight')).toEqual(['bold', 'Regular (not set)', null]);
    expect(swatch('Color')).toEqual([named('#b91c1c'), null]);
    expect(described(box('Underline'))).toBeNull();
    expect(screen.queryByText(/^(From|Inherited)/)).toBeNull();
  });
});

describe('a value the field cannot show', () => {
  it('writes a colour out on the source line', () => {
    open(doc('{ type: text, text: a, styleNames: [s] }', 'styles:\n  s: { color: blue }\n'));
    expect(swatch('Color')).toEqual(['Not set', 'From style "s" (blue)']);
  });

  it('leaves a relative size as it is written, with nothing to step from', () => {
    open(
      doc(
        '{ type: container, style: { fontSize: 2em, letterSpacing: 0.1em }, items: [{ type: text, text: a }] }',
      ),
      { path: `${FIRST}.items[0]` },
    );
    expect([field('Font size')[1], field('Letter spacing')[1]]).toEqual(['2em', '0.1em']);
    for (const label of ['Font size', 'Letter spacing']) {
      for (const verb of ['Increase', 'Decrease']) {
        const button = screen.getByRole('button', { name: `${verb} ${label}` });
        expect((button as HTMLButtonElement).disabled).toBe(true);
      }
    }
    expect(screen.getAllByText(RELATIVE)).toHaveLength(2);
  });
});

const RELATIVE = 'Values in percent or em cannot be stepped. Type the value instead.';

describe('a value of the item that ▲▼ cannot step from', () => {
  it('stops the buttons, whatever is under it', () => {
    open(doc('{ type: table, data: { key: rows }, columns: [], style: { letterSpacing: 0.1em } }'));
    const button = screen.getByRole('button', { name: 'Increase Letter spacing' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryAllByText(RELATIVE)).toHaveLength(1);
  });
});

describe('the unit of a value the field shows without one', () => {
  const beside = (label: string) => screen.getByLabelText(label).parentElement?.textContent;

  it('is pt, with the units that can be typed instead', () => {
    open(doc('{ type: text, text: a }'));
    expect(beside('Font size')).toBe('ptmm, cm, in too');
    expect(beside('Letter spacing')).toBe('ptmm, em too; no %');
    expect(beside('Line height')).toBe('');
  });

  it('takes a size typed in another unit', () => {
    open(doc('{ type: text, text: a }'));
    fireEvent.blur(screen.getByLabelText('Font size'), { target: { value: '5mm' } });
    expect(file()).toContain('style: { fontSize: 5mm }');
  });
});

describe('▲▼ on an unset field', () => {
  it.each([
    ['Letter spacing', 'letterSpacing: 2', 'letterSpacing: 2.5', 'letterSpacing: 2'],
    ['Font size', 'fontSize: 12', 'fontSize: 13', 'fontSize: 12'],
    ['Line height', 'lineHeight: 1.6', 'lineHeight: 1.7', 'lineHeight: 1.6'],
    ['Opacity', 'opacity: 0.5', 'opacity: 0.6', 'opacity: 0.5'],
  ])('steps %s from the value of the style', (label, named, up, back) => {
    const styled = (own: string) =>
      doc(`{ type: text, text: a, styleNames: [s]${own} }`, `styles:\n  s: { ${named} }\n`);
    open(styled(''));
    fireEvent.click(screen.getByRole('button', { name: `Increase ${label}` }));
    expect(file()).toContain(`style: { ${up} }`);
    fireEvent.click(screen.getByRole('button', { name: `Decrease ${label}` }));
    expect(file()).toContain(`style: { ${back} }`);
  });

  it('steps the size and the line height from the values the engine starts at', () => {
    open(doc('{ type: text, text: a }'));
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Font size' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Line height' }));
    expect(file()).toContain('style: { fontSize: 9, lineHeight: 1.5 }');
  });

  it('stops at the smallest size and line height the engine takes', () => {
    open(
      doc(
        '{ type: container, style: { fontSize: 1, lineHeight: 0.1 }, items: [{ type: text, text: a }] }',
      ),
      { path: `${FIRST}.items[0]` },
    );
    const before = file();
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Font size' }));
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Line height' }));
    expect(file()).toBe(before);
  });
});

describe('a control whose key goes from unset to set and back', () => {
  const named = (style: string) =>
    doc('{ type: text, text: a, styleNames: [s] }', `styles:\n  s: { ${style} }\n`);
  const plain = doc('{ type: text, text: a }');
  /** The control stays the element the author is on: the same one, with the focus. */
  const holds = (control: HTMLElement) => {
    expect(control.isConnected).toBe(true);
    expect(document.activeElement).toBe(control);
  };

  it('keeps the ▲ of a stepper, so two presses in a row are two steps', () => {
    open(plain);
    const up = screen.getByRole('button', { name: 'Increase Letter spacing' });
    up.focus();
    fireEvent.click(up);
    holds(up);
    fireEvent.click(up);
    expect(file()).toContain('style: { letterSpacing: 1 }');
    fireEvent.blur(screen.getByLabelText('Letter spacing'), { target: { value: '' } });
    expect(file()).not.toContain('letterSpacing');
    holds(up);
  });

  it('writes a typed value and then the step of a ▲ held from before', () => {
    open(plain);
    const up = screen.getByRole('button', { name: 'Increase Letter spacing' });
    fireEvent.blur(screen.getByLabelText('Letter spacing'), { target: { value: '5' } });
    expect(file()).toContain('style: { letterSpacing: 5 }');
    fireEvent.click(up);
    expect(file()).toContain('style: { letterSpacing: 5.5 }');
  });

  it('keeps a decoration box', () => {
    open(plain);
    const underline = box('Underline');
    underline.focus();
    fireEvent.click(underline);
    expect(file()).toContain('style: { textDecoration: underline }');
    holds(underline);
    fireEvent.click(underline);
    expect(file()).not.toContain('textDecoration');
    holds(underline);
  });

  it('keeps a select that has a source line', () => {
    open(named('fontWeight: bold'));
    const weight = screen.getByLabelText('Weight');
    weight.focus();
    fireEvent.change(weight, { target: { value: 'normal' } });
    expect(file()).toContain('style: { fontWeight: normal }');
    holds(weight);
    fireEvent.change(weight, { target: { value: '' } });
    expect(file()).not.toContain('fontWeight: normal');
    holds(weight);
  });

  it('keeps a control of a column', () => {
    const text = doc(
      '{ type: table, data: { key: rows }, columns: [{ label: A, data: { key: a } }] }',
      'defaults:\n  style: { fontWeight: bold }\n',
    );
    render(<Panel text={text} path={`${FIRST}.columns[0]`} />);
    const weight = screen.getByLabelText('Weight');
    expect(described(weight)).toBe('From document defaults');
    weight.focus();
    fireEvent.change(weight, { target: { value: 'normal' } });
    expect(file()).toContain('fontWeight: normal');
    expect(described(weight)).toBeNull();
    holds(weight);
    fireEvent.change(weight, { target: { value: '' } });
    expect(file()).not.toContain('fontWeight: normal');
    holds(weight);
  });
});

describe('a character grid', () => {
  const grid = 'grid: { charsPerLine: 5, lines: 2 }';
  const CONTAINER = 'fontSize: 14, textAlign: center, fontWeight: bold, textCombineUpright: all';
  const paper = (mode: string, style = CONTAINER) =>
    doc(
      `{ type: container, style: { ${style} }, items: [{ type: char_grid, writingMode: ${mode}, ${grid} }] }`,
    );
  const at = { path: `${FIRST}.items[0]` };

  it('shows no size, which its cells decide, and its own start of the line', () => {
    open(paper('horizontal_tb'), at);
    expect(field('Font size')).toEqual(['', '', null]);
    for (const verb of ['Increase', 'Decrease']) {
      const button = screen.getByRole('button', { name: `${verb} Font size` });
      expect((button as HTMLButtonElement).disabled).toBe(true);
    }
    expect(field('Text alignment')).toEqual(['', 'Left (not set)', null]);
    expect(field('Weight')).toEqual(['', 'Bold (not set)', 'Inherited from the level above']);
  });

  it('names the start of a vertical line, and shows Off for a combination it ignores', () => {
    open(paper('vertical_rl'), at);
    expect(field('Text alignment')).toEqual(['', 'Top (not set)', null]);
    expect(field('Horizontal in vertical')).toEqual(['', 'Off (not set)', null]);
  });

  it('shows a combination it does take', () => {
    open(paper('vertical_rl', 'textCombineUpright: { digits: 2 }'), at);
    expect(field('Horizontal in vertical')).toEqual([
      '',
      'Up to 2 digits (not set)',
      'Inherited from the level above',
    ]);
  });

  it('shows that it combines nothing where nothing asks for it', () => {
    open(paper('vertical_rl', 'fontWeight: bold'), at);
    expect(field('Horizontal in vertical')).toEqual(['', 'Off (not set)', null]);
  });
});

describe('a vertical text', () => {
  it('shows a combination of the whole text, which a character grid ignores', () => {
    open(
      doc(
        '{ type: container, style: { writingMode: vertical_rl, textCombineUpright: all }, items: [{ type: text, text: a }] }',
      ),
      { path: `${FIRST}.items[0]` },
    );
    expect(field('Horizontal in vertical')).toEqual([
      '',
      'Whole text in one character space (not set)',
      'Inherited from the level above',
    ]);
  });

  it('shows a line-break rule the engine does not know as it is written', () => {
    open(doc('{ type: text, text: a, style: { lineBreak: invalid } }'));
    const select = screen.getByLabelText('Line-break rules') as HTMLSelectElement;
    expect(select.selectedOptions[0].textContent).toBe('invalid');
  });
});

describe('the source of a value', () => {
  it('opens the styles or the document defaults, and a container is only named', () => {
    const onSource = vi.fn();
    open(
      doc(
        '{ type: container, style: { letterSpacing: 1 }, items: [{ type: text, text: a, styleNames: [s] }] }',
        'defaults:\n  style: { lineHeight: 1.6 }\nstyles:\n  s: { fontSize: 12 }\n',
      ),
      { path: `${FIRST}.items[0]`, onSource },
    );
    fireEvent.click(screen.getByRole('button', { name: 'From style "s", Document settings' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'From document defaults, Document settings' }),
    );
    expect(onSource.mock.calls).toEqual([['styles'], ['defaults']]);
    expect(screen.getByText('Inherited from the level above').closest('button')).toBeNull();
  });
});
