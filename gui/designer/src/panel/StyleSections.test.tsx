// The decoration tab of a type whose style keys are all drawn from the key
// catalog, driven through PropertyPanel over a real editor. `textGlow` is a key
// no code here knows, added to the catalog as an engine release would add it.

import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useEditor } from '../editor/useEditor';
import type { DefaultsSection } from '../hooks/useDocViews';
import { DEFAULT_CATALOG } from '../i18n/catalog';
import { I18nProvider } from '../i18n/context';
import { PropertyPanel } from './PropertyPanel';

vi.mock('../../../../engine/authoring/reference/catalog.schema.json', async (original) => {
  const catalog = structuredClone((await original<{ default: CatalogDocument }>()).default);
  const { Style, Item } = catalog.$defs;
  Style.properties.textGlow = {
    enum: ['none', 'soft'],
    'x-shojiku-capability': 'style.textGlow',
    'x-shojiku-inherited': false,
    'x-shojiku-initial': 'none',
  };
  for (const branch of Item.oneOf) {
    branch['x-shojiku-style-keys']?.push('textGlow');
  }
  return { default: catalog };
});

interface CatalogDocument {
  readonly $defs: {
    readonly Style: { readonly properties: Record<string, unknown> };
    readonly Item: { readonly oneOf: readonly { 'x-shojiku-style-keys'?: string[] }[] };
  };
}

const PATH = 'sections.body.items[0]';
/** What an engine lists that takes a `style` on a shape and a form mark. */
const SHAPES = 'style.shapes.unified';

/** Each type drawn this way, as an item with nothing set. */
const TYPES = {
  rect: ['type: rect'],
  image: ['type: image', 'src: a.png'],
  qr_code: ['type: qr_code', 'text: hi'],
  ellipse: ['type: ellipse'],
  checkbox: ['type: checkbox'],
} as const;
type RowType = keyof typeof TYPES;

/** An item of `type` with the lines of `style`, and named styles before it. */
function source(type: RowType, style: readonly string[] = [], extra: readonly string[] = []) {
  const [first, ...rest] = TYPES[type];
  return [
    'styles:',
    '  s: { borderRadius: 4, opacity: 0.5, backgroundColor: "#112233" }',
    'sections:',
    '  body:',
    '    type: flow',
    '    items:',
    `      - ${first}`,
    ...rest.map((line) => `        ${line}`),
    ...extra.map((line) => `        ${line}`),
    ...(style.length === 0 ? [] : ['        style:']),
    ...style.map((line) => `          ${line}`),
    '',
  ].join('\n');
}

function Harness({
  text,
  capabilities,
  onNavigateDefaults,
}: {
  readonly text: string;
  readonly capabilities?: readonly string[];
  readonly onNavigateDefaults?: (section: DefaultsSection) => void;
}) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <PropertyPanel
        controller={editor}
        path={PATH}
        capabilities={capabilities}
        onNavigateDefaults={onNavigateDefaults}
      />
      <button type="button" onClick={editor.undo}>
        undo
      </button>
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

function open(text: string, capabilities?: readonly string[]) {
  const onNavigateDefaults = vi.fn();
  render(
    <Harness text={text} capabilities={capabilities} onNavigateDefaults={onNavigateDefaults} />,
  );
  fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
  return onNavigateDefaults;
}

const translated = (key: string) => DEFAULT_CATALOG.en.chrome[key];
const doc = () => screen.getByTestId('doc').textContent;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const field = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement;

function type(name: string, text: string) {
  fireEvent.change(field(name), { target: { value: text } });
  fireEvent.blur(field(name));
}

/** The section toggles, by title, with what each says while closed. */
const sections = () =>
  Array.from(document.querySelectorAll('h3 > button'), (button) =>
    Array.from(button.querySelectorAll('span'), (part) => part.textContent),
  );
const titles = () => sections().map(([title]) => title);

/** The labels of the rows in one open section or disclosure, in order. */
const rows = (within_: ParentNode = document) =>
  Array.from(
    within_.querySelectorAll('[data-field-row] [id$="-label"]'),
    (label) => label.textContent,
  );

describe.each(Object.keys(TYPES) as RowType[])('%s', (name) => {
  it('has a row for a key the engine added, and a pick writes it', () => {
    open(source(name));
    expect(titles()).toEqual(['Fill and border', 'Opacity', 'Styles']);
    press('More settings');
    const glow = screen.getByLabelText('textGlow') as HTMLSelectElement;
    expect(glow.selectedOptions[0].textContent).toBe('none (not set)');
    fireEvent.change(glow, { target: { value: 'soft' } });
    expect(doc()).toBe(source(name, ['textGlow: soft']));
    press('undo');
    expect(doc()).toBe(source(name));
  });

  it('shows a key it does not take with its value, and × removes the key and the row', () => {
    open(source(name, ['fontSize: 12', 'opacity: 0.5']));
    const row = screen.getByRole('group', {
      name: 'Font size',
      description: 'This setting has no effect here.',
    });
    expect(row.textContent).toBe('12pt');
    expect(within(row).queryByRole('textbox')).toBeNull();
    press('Clear Font size');
    expect(doc()).toBe(source(name, ['opacity: 0.5']));
    expect(screen.queryByText('Font size')).toBeNull();
    press('undo');
    expect(doc()).toBe(source(name, ['fontSize: 12', 'opacity: 0.5']));
  });
});

it.each([
  ['verticalAlign: middle', 'Vertical alignment', 'Middle'],
  ['borderStyle: dashed', 'Border type', 'Dashed'],
  ['textOverflow: hidden', 'Text overflow', 'hidden'],
])('says %s, which has no effect on an ellipse, in the words of the panel', (set, name, said) => {
  open(source('ellipse', [set]));
  for (const closed of screen.queryAllByRole('button', { expanded: false })) {
    fireEvent.click(closed);
  }
  expect(screen.getByRole('group', { name }).textContent).toBe(said);
});

describe('the fill and border section', () => {
  it('has the fill, the picture of the border, then the corners', () => {
    open(source('rect'));
    expect(rows()).toEqual(['Background', 'Corner radius']);
    const [fill, corners] = document.querySelectorAll('[data-field-row]');
    const picture = screen.getByRole('button', { name: 'Top border' });
    const after = Node.DOCUMENT_POSITION_FOLLOWING;
    expect(fill.compareDocumentPosition(picture) & after).toBe(after);
    expect(picture.compareDocumentPosition(corners) & after).toBe(after);
    // The picture is an item's: a table's also says what its frame is.
    expect(screen.queryByText(translated('border.tableNote'))).toBeNull();
    // The corners are edited in one place.
    expect(screen.getAllByLabelText('Corner radius')).toHaveLength(1);
  });

  it('writes a border through the picture and keeps its keys out of the rows', () => {
    open(source('rect'));
    press('All sides');
    expect(doc()).toBe(source('rect', ['borderWidth: 1']));
    expect(rows()).toEqual(['Background', 'Corner radius']);
  });

  it('takes a corner radius with its unit, refuses one it cannot draw, and steps it', () => {
    open(source('rect'));
    type('Corner radius', '50%');
    expect(doc()).toBe(source('rect', ['borderRadius: 50%']));
    type('Corner radius', '-1');
    expect(doc()).toBe(source('rect', ['borderRadius: 50%']));
    type('Corner radius', '2.25');
    press('Increase Corner radius');
    expect(doc()).toBe(source('rect', ['borderRadius: 3.25']));
    press('undo');
    expect(doc()).toBe(source('rect', ['borderRadius: 2.25']));
  });

  it('shows the corners a named style gives, and emptying the field leaves them', () => {
    const named = (...style: string[]) => source('rect', style, ['styleNames: [ s ]']);
    const navigate = open(named('borderRadius: 9'));
    type('Corner radius', '');
    expect(doc()).toBe(named());
    expect([field('Corner radius').value, field('Corner radius').placeholder]).toEqual(['', '4']);
    fireEvent.click(screen.getAllByText('From style "s"')[1]);
    expect(navigate).toHaveBeenCalledWith('styles');
    type('Corner radius', '0');
    expect(doc()).toBe(named('borderRadius: 0'));
  });

  it('shows 0 in gray for corners nothing sets, which is no value', () => {
    open(source('rect'));
    const corners = field('Corner radius');
    expect([corners.value, corners.placeholder]).toEqual(['', '0']);
    expect(corners.getAttribute('aria-describedby')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Clear Corner radius' })).toBeNull();
    fireEvent.blur(corners);
    expect(doc()).toBe(source('rect'));
    press('Increase Corner radius');
    expect(doc()).toBe(source('rect', ['borderRadius: 1']));
  });

  it('explains the corners beside their label', () => {
    open(source('rect'));
    press('Rounded corners');
    expect(screen.getByText(/gives an ellipse/)).toBeTruthy();
    // The two rows have one `?` between them, besides the picture's own.
    const hints = document.querySelectorAll('[data-row-help]');
    expect(Array.from(hints, (hint) => hint.parentElement?.textContent)).toEqual([
      expect.stringContaining('Corner radius'),
    ]);
    expect(screen.queryByRole('button', { name: 'About Fill and border' })).toBeNull();
  });
});

describe('the opacity section', () => {
  it('says that a QR code stays opaque', () => {
    open(source('qr_code'));
    press('About Opacity');
    expect(screen.getByText(/only to the fill and the border/)).toBeTruthy();
  });

  it('writes the percentage as a fraction, and says that all of an image fades', () => {
    open(source('image'));
    press('Opacity');
    type('Opacity', '40');
    expect(doc()).toBe(source('image', ['opacity: 0.4']));
    press('About Opacity');
    expect(screen.getByText(/Applies to what this item draws itself/)).toBeTruthy();
  });
});

describe('a closed section', () => {
  it('says what is set in it, keys without effect included', () => {
    open(
      source('image', [
        'fontSize: 12',
        'letterSpacing: 2',
        'textDecoration: underline',
        'writingMode: vertical_rl',
        'lineBreak: strict',
        'overflow: hidden',
        'backgroundColor: "#eeeeee"',
        'opacity: 0.4',
      ]),
    );
    press('Text');
    expect(sections()).toEqual([
      ['Text', '12pt · Letter spacing 2pt · Underline'],
      ['Vertical text & line breaks', 'Vertical · Strict'],
      ['Overflow', 'Cut off at the edge'],
      ['Fill and border', 'Fill #eeeeee'],
      ['Opacity', '40%'],
      ['Styles', 'None'],
    ]);
  });

  it('says that a box has a border, and not its width as of an outline', () => {
    open(source('rect', ['borderWidth: 2', 'backgroundColor: "#eeeeee"']));
    press('Fill and border');
    expect(sections()[0]).toEqual(['Fill and border', 'Fill #eeeeee · Border on']);
  });
});

describe('a section with a value that cannot be shown', () => {
  it('says a corner radius, beside the fill and by itself', () => {
    open(source('image', ['backgroundColor: "#eeeeee"', 'borderRadius: 3']));
    press('Fill and border');
    expect(sections()[0]).toEqual(['Fill and border', 'Fill #eeeeee · Corner radius 3pt']);
    press('Fill and border');
    press('Clear Background');
    press('Fill and border');
    expect(sections()[0]).toEqual(['Fill and border', 'Corner radius 3pt']);
  });

  it('says a line height, and a decoration that draws no line', () => {
    open(source('image', ['lineHeight: 1.5', 'textDecoration: none']));
    press('Text');
    expect(sections()[0]).toEqual(['Text', 'Underline & strikethrough None · Line height 1.5']);
  });

  /** What the section `title` says while closed, and what its row `label` says. */
  const both = (title: string, label: string) => {
    const said = () => sections().find(([shown]) => shown === title)?.[1];
    const button = screen.getByRole('button', { name: title });
    if (button.getAttribute('aria-expanded') === 'true') {
      fireEvent.click(button);
    }
    const closed = said();
    press(title);
    return [closed, screen.getByRole('group', { name: label }).textContent];
  };
  const sentence = translated('panel.schema.readOnly.value');

  it.each([
    ['Opacity', 'Opacity', 'opacity: 4'],
    ['Opacity', 'Opacity', 'opacity: -1'],
    ['Opacity', 'Opacity', 'opacity: 40%'],
    ['Opacity', 'Opacity', 'opacity: true'],
    ['Opacity', 'Opacity', 'opacity: [0.5]'],
    ['Opacity', 'Opacity', 'opacity: { a: 1 }'],
    ['Opacity', 'Opacity', "opacity: ''"],
    ['Fill and border', 'Background', 'backgroundColor: [red]'],
    ['Fill and border', 'Background', 'backgroundColor: red'],
    ['Fill and border', 'Corner radius', 'borderRadius: -4'],
    ['Text', 'Font size', 'fontSize: { a: 1 }'],
    ['Text', 'Line height', 'lineHeight: [1]'],
    ['Vertical text & line breaks', 'Line-break rules', 'lineBreak: [strict]'],
    ['Overflow', 'Content overflow', 'overflow: { a: 1 }'],
  ])('%s says so closed as its row %s does, for %s', (title, label, line) => {
    open(source('rect', [line]));
    const [closed, row] = both(title, label);
    expect(closed).toBe(`${label} (can't be shown here)`);
    expect(row).toContain(sentence);
  });

  it('says so after a value that can be', () => {
    open(source('image', ['fontSize: 12', 'letterSpacing: [2]']));
    const [closed, row] = both('Text', 'Letter spacing');
    expect(closed).toBe("12pt · Letter spacing (can't be shown here)");
    expect(row).toContain(sentence);
  });

  it('shows a value without effect as text, one no field would take included', () => {
    open(source('image', ['color: red', 'backgroundColor: red']), []);
    expect(both('Text', 'Color')).toEqual(['Color red', expect.stringMatching(/^red/)]);
    expect(both('Fill and border', 'Background')).toEqual([
      'Background red',
      expect.stringMatching(/^red/),
    ]);
  });
});

describe('a closed opacity section', () => {
  const said = (opacity: string) => {
    open(source('rect', [`opacity: ${opacity}`]));
    return sections()[1][1];
  };

  it('says that nothing is set where nothing is', () => {
    open(source('rect'));
    expect(sections()[1]).toEqual(['Opacity', 'Not set']);
  });

  it.each([
    ['0', '0%'],
    ['1', '100%'],
    ['0.125', '12.5%'],
  ])('says %s as the percentage in its field', (opacity, percent) => {
    expect(said(opacity)).toBe(percent);
  });
});

describe('an engine without a key', () => {
  it('has no field for it, and shows a value in the file as one without effect', () => {
    open(source('image', ['opacity: 0.4', 'borderStyle: dashed', 'textGlow: soft']), []);
    expect(titles()).toEqual(['Fill and border', 'Opacity', 'Styles']);
    expect(rows()).toEqual(['Border type']);
    expect(screen.queryByRole('button', { name: 'Top border' })).toBeNull();
    press('Opacity');
    press('More settings (1 set)');
    expect(rows()).toEqual(['Border type', 'Opacity', 'textGlow']);
    expect(screen.getAllByText('This setting has no effect here.')).toHaveLength(3);
    expect(document.querySelector('[data-field-row] input, [data-field-row] select')).toBeNull();
  });

  it('has only the named styles when the file sets nothing', () => {
    open(source('rect'), []);
    expect(titles()).toEqual(['Styles']);
    expect(screen.queryByRole('button', { name: /More settings/ })).toBeNull();
  });

  it('keeps the picture alone, and the line type out of it', () => {
    open(source('rect', ['borderStyle: dashed']), [SHAPES, 'style.border', 'style.border.sides']);
    expect(titles()).toEqual(['Fill and border', 'Styles']);
    expect(screen.getByRole('button', { name: 'Top border' })).toBeTruthy();
    expect(rows()).toEqual(['Border type']);
  });

  it('leaves the line type to the picture that edits it', () => {
    open(source('rect', ['borderStyle: dashed']), [SHAPES, 'style.border', 'style.borderStyle']);
    expect(rows()).toEqual([]);
    expect(screen.getByLabelText('Line type')).toBeTruthy();
  });

  it.each(['rect', 'ellipse', 'checkbox'] as const)(
    'that takes no style on a %s has rows only to remove what is set',
    (type) => {
      const older = [
        ...['style.backgroundColor', 'style.border', 'style.border.sides', 'style.borderStyle'],
        ...['style.borderRadius', 'style.opacity'],
      ];
      open(source(type, ['backgroundColor: "#ff0000"', 'borderWidth: 1']), older);
      expect(titles()).toEqual(['Fill and border', 'Styles']);
      expect(rows()).toEqual(['Background', 'Border width']);
      expect(screen.getAllByText('This setting has no effect here.')).toHaveLength(2);
      expect(screen.queryByRole('button', { name: 'Top border' })).toBeNull();
      press('Clear Background');
      press('Clear Border width');
      expect(titles()).toEqual(['Styles']);
      expect(doc()).toBe(source(type));
    },
  );
});

describe('a value the panel cannot change', () => {
  it('keeps its row, and × removes it', () => {
    open(source('rect', ['borderRadius: -4']));
    expect(screen.getByRole('group', { name: 'Corner radius' }).textContent).toContain(
      "can't be shown or changed here",
    );
    press('Clear Corner radius');
    expect(doc()).toBe(source('rect'));
    expect(document.activeElement).toBe(field('Corner radius'));
  });

  it('of a key without effect is named, not spelled out', () => {
    open(source('rect', ['fontSize: { a: 1 }']));
    expect(screen.getByRole('group', { name: 'Font size' }).textContent).toBe(
      "This setting has a value that can't be shown or changed here.",
    );
  });
});

describe('the focus after ×', () => {
  const toggle = (name: string) => screen.getByRole('button', { name });

  it('is on the next section when the section went away with its row', () => {
    open(source('rect', ['fontSize: 12']));
    expect(titles()[0]).toBe('Text');
    press('Clear Font size');
    expect(titles()[0]).toBe('Fill and border');
    expect(document.activeElement).toBe(toggle('Fill and border'));
  });

  it('is on its own section when only the row went away', () => {
    open(source('rect', ['borderStyle: dashed']), [SHAPES, 'style.border']);
    press('Clear Border type');
    expect(document.activeElement).toBe(toggle('Fill and border'));
  });

  it('is on the row under the picture when the one above it went away', () => {
    open(source('image', ['backgroundColor: "#eeeeee"']), [
      'style.backgroundColor',
      'style.border',
      'style.borderRadius',
    ]);
    expect(rows()).toEqual(['Background', 'Corner radius']);
    press('Clear Background');
    expect(rows()).toEqual(['Corner radius']);
    expect(document.activeElement).toBe(field('Corner radius'));
  });

  it('is on its own section when no row is left under the picture', () => {
    open(source('image', ['backgroundColor: "#eeeeee"']), [
      'style.backgroundColor',
      'style.border',
    ]);
    press('Clear Background');
    expect(rows()).toEqual([]);
    expect(document.activeElement).toBe(toggle('Fill and border'));
  });

  it('is on the last section when More settings went away', () => {
    open(source('rect', ['textGlow: soft']), ['style.opacity']);
    press('More settings (1 set)');
    press('Clear textGlow');
    expect(screen.queryByRole('button', { name: /More settings/ })).toBeNull();
    expect(document.activeElement).toBe(toggle('Styles'));
  });
});
