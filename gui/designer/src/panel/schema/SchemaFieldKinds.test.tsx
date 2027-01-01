// The control kinds no named-style key has — a checkbox, a reference picker,
// an entry map, a shape the catalog could not read, a composite with no
// editor — over fixture fields, and what each kind draws while unset and where
// its row puts it, plus what needs a fixture initial: a number
// stepped from its initial while unset (and `-0` written as 0), and the list's
// `overflowText` with its catalog initial as the placeholder.

import { type CatalogField, surfaceFields } from '@shojiku/designer-core';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LiveHost } from '../../testkit/schemaHost';
import type { FormatOption } from '../formatModel';
import type { PickerOption } from '../pickerModel';
import { COMPOSITES } from './composites';
import type { FieldEdit } from './fieldEdit';
import { widgetFor } from './widgets';
import type { RefOptions } from './widgetTypes';

function field(key: string, spec: CatalogField['spec'], initial?: unknown): CatalogField {
  return {
    key,
    spec,
    needs: [],
    condition: undefined,
    inert: [],
    below: [],
    required: false,
    initial,
  };
}

const BASE = 'sections:\n  body:\n    type: flow\n    items: []\n';

function source(...body: string[]): string {
  return `styles:\n  s:\n    fontSize: 9\n${body.map((l) => `    ${l}\n`).join('')}${BASE}`;
}

function doc(): string {
  return screen.getByTestId('doc').textContent ?? '';
}

const DATA_KEYS: readonly PickerOption[] = [
  { key: 'price', label: 'Price', type: 'number', sample: '120', enumValues: [] },
];
const FORMATS: readonly FormatOption[] = [
  { spelling: 'yen', labelKey: undefined, samples: [], origin: undefined, dropsTime: false },
];

describe('a key the Designer has no words for yet', () => {
  it('is drawn with its own name and spellings, and writes', () => {
    const src = source();
    const glow = field('textGlow', { kind: 'enum', values: ['soft', 'hard'] }, 'soft');
    render(<LiveHost source={src} fields={[glow]} context={{ unset: 'initial' }} />);
    const select = screen.getByLabelText('textGlow') as HTMLSelectElement;
    expect(Array.from(select.options, (option) => option.textContent)).toEqual([
      'soft (not set)',
      'soft',
      'hard',
    ]);
    fireEvent.change(select, { target: { value: 'hard' } });
    expect(doc()).toBe(source('textGlow: hard'));
    fireEvent.click(screen.getByRole('button', { name: 'Clear textGlow' }));
    expect(doc()).toBe(src);
  });
});

describe('a boolean key', () => {
  it('authors the state its initial value does not stand for, and removes the other', () => {
    const src = source();
    render(<LiveHost source={src} fields={[field('lineHeight', { kind: 'boolean' })]} />);
    const box = screen.getByRole('checkbox', { name: 'Line height' });
    fireEvent.click(box);
    expect(doc()).toContain('lineHeight: true');
    fireEvent.click(box);
    expect(doc()).toBe(src);
  });

  it('shows an initial of true as ticked, and writes false only to untick it', () => {
    const src = source();
    render(<LiveHost source={src} fields={[field('color', { kind: 'boolean' }, true)]} />);
    const box = screen.getByRole('checkbox', { name: 'Color' }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(doc()).toContain('color: false');
    fireEvent.click(box);
    expect(doc()).toBe(src);
  });

  it('edits a written value that equals the initial, and removes it on the second click', () => {
    const src = source('color: true');
    render(<LiveHost source={src} fields={[field('color', { kind: 'boolean' }, true)]} />);
    const box = screen.getByRole('checkbox', { name: 'Color' }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(doc()).toContain('color: false');
    fireEvent.click(box);
    expect(doc()).toBe(source());
  });

  it('shows a string on the read-only row', () => {
    render(
      <LiveHost
        source={source("lineHeight: 'true'")}
        fields={[field('lineHeight', { kind: 'boolean' })]}
      />,
    );
    expect(screen.queryAllByRole('checkbox')).toEqual([]);
    expect(
      screen.getByText("This setting has a value that can't be shown or changed here."),
    ).toBeTruthy();
  });
});

describe('a measure key', () => {
  it('writes zero for a typed negative zero, and steps an unset field from its initial', () => {
    const src = source();
    const number = field('lineHeight', { kind: 'number', bounds: {} }, 1.2);
    render(<LiveHost source={src} fields={[number]} context={{ unset: 'initial' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Increase Line height' }));
    expect(doc()).toContain('lineHeight: 1.3');
    fireEvent.blur(screen.getByLabelText('Line height'), { target: { value: '-0' } });
    expect(doc()).toContain('lineHeight: 0\n');
  });
});

describe('a length key', () => {
  const RELATIVE = 'Values in percent or em cannot be stepped. Type the value instead.';
  const length = (units: string[], initial?: string) =>
    field('letterSpacing', { kind: 'length', bounds: {}, units }, initial);

  it.each([
    ['its own', source('letterSpacing: 0.1em'), undefined],
    ['the one it is without the key', source(), '2em'],
  ])('says why ▲▼ are off over a relative value: %s', (_, src, initial) => {
    render(
      <LiveHost
        source={src}
        fields={[length(['em', 'pt'], initial)]}
        context={{ unset: 'initial' }}
      />,
    );
    expect(screen.getByText(RELATIVE)).toBeTruthy();
  });

  it.each([
    ['a value of its own over a relative one', source('letterSpacing: 2'), '2em'],
    ['no value', source(), undefined],
  ])('says nothing over %s', (_, src, initial) => {
    render(
      <LiveHost
        source={src}
        fields={[length(['em', 'pt'], initial)]}
        context={{ unset: 'initial' }}
      />,
    );
    expect(screen.queryByText(RELATIVE)).toBeNull();
  });

  it.each([
    [['em', 'mm'], 'mm, em too; no %'],
    [['em', 'mm', '%'], 'mm, cm, in too'],
  ])('names the other units it takes: %j', (units, words) => {
    render(<LiveHost source={source()} fields={[length(units)]} />);
    expect(screen.getByText(words)).toBeTruthy();
  });

  it('names none where it takes neither em nor %', () => {
    render(<LiveHost source={source()} fields={[length(['cm', 'in', 'mm', 'pt'])]} />);
    expect(screen.queryByText(/ too/)).toBeNull();
  });
});

describe('a reference key', () => {
  it('offers the data-key picker where the host gives data keys', () => {
    const edits: FieldEdit[] = [];
    render(
      <LiveHost
        source={source('text: price')}
        fields={[field('text', { kind: 'ref', ref: 'dataKey' })]}
        context={{ unset: 'blank', refs: { dataKey: DATA_KEYS } }}
        edits={edits}
      />,
    );
    expect(screen.getByRole('button', { name: 'Choose a data field' })).toBeTruthy();
    fireEvent.blur(screen.getByLabelText('Text'), { target: { value: 'total' } });
    expect(edits).toEqual([{ keys: ['text'], value: 'total' }]);
  });

  it('offers the format picker where the host gives formats', () => {
    render(
      <LiveHost
        source={source()}
        fields={[field('text', { kind: 'ref', ref: 'format' })]}
        context={{ unset: 'blank', refs: { format: FORMATS } }}
      />,
    );
    expect(screen.getByRole('button', { name: 'Choose a format' })).toBeTruthy();
    fireEvent.blur(screen.getByLabelText('Text'), { target: { value: 'yen' } });
    expect(doc()).toContain('text: yen');
  });

  it('is typed as text where the host offers no pickers at all', () => {
    render(
      <LiveHost source={source()} fields={[field('text', { kind: 'ref', ref: 'dataKey' })]} />,
    );
    expect(screen.queryByRole('button', { name: 'Choose a data field' })).toBeNull();
    fireEvent.blur(screen.getByLabelText('Text'), { target: { value: 'price' } });
    expect(doc()).toContain('text: price');
  });

  it('is typed as text where the host offers no names of its kind', () => {
    render(
      <LiveHost
        source={source()}
        fields={[field('text', { kind: 'ref', ref: 'style' })]}
        context={{ unset: 'blank', refs: { dataKey: DATA_KEYS } }}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Choose a data field' })).toBeNull();
    fireEvent.blur(screen.getByLabelText('Text'), { target: { value: 'heading' } });
    expect(doc()).toContain('text: heading');
  });
});

describe('an unset key', () => {
  it('draws an empty control of its kind', () => {
    const kinds: readonly CatalogField['spec'][] = [
      { kind: 'ref', ref: 'dataKey' },
      { kind: 'ref', ref: 'format' },
      { kind: 'text' },
      { kind: 'enum', values: ['a'] },
      { kind: 'composite', name: 'TextCombineUpright' },
    ];
    const pickers = { dataKey: DATA_KEYS, format: FORMATS };
    const values = kinds.map((spec) => {
      const { unmount } = render(
        <LiveHost
          source={source()}
          fields={[field('text', spec)]}
          context={{ unset: 'blank', refs: pickers }}
        />,
      );
      const { value } = screen.getByLabelText('Text') as HTMLInputElement;
      unmount();
      return value;
    });
    expect(values).toEqual(['', '', '', '', '']);
  });

  it('reads a null as unset', () => {
    render(
      <LiveHost source={source('color: ~')} fields={[field('color', { kind: 'boolean' }, true)]} />,
    );
    expect((screen.getByRole('checkbox', { name: 'Color' }) as HTMLInputElement).checked).toBe(
      true,
    );
  });
});

describe('a choice with values that do nothing here', () => {
  const inert = (one: CatalogField, ...values: string[]): CatalogField => ({
    ...one,
    inert: values,
  });
  const offered = (label: string) =>
    Array.from((screen.getByLabelText(label) as HTMLSelectElement).options, (o) => o.value);

  it('leaves them out, unless the file has one', () => {
    const glow = inert(field('textGlow', { kind: 'enum', values: ['soft', 'hard'] }), 'hard');
    const { unmount } = render(<LiveHost source={source()} fields={[glow]} />);
    expect(offered('textGlow')).toEqual(['', 'soft']);
    unmount();
    render(<LiveHost source={source('textGlow: hard')} fields={[glow]} />);
    expect(offered('textGlow')).toEqual(['', 'soft', 'hard']);
    expect((screen.getByLabelText('textGlow') as HTMLSelectElement).value).toBe('hard');
  });

  it('leaves them out of the horizontal-in-vertical choices too', () => {
    const combine = field('textCombineUpright', { kind: 'composite', name: 'TextCombineUpright' });
    render(<LiveHost source={source()} fields={[inert(combine, 'all', 'digits4')]} />);
    expect(offered('Horizontal in vertical')).toEqual(['', 'none', 'digits2', 'digits3']);
  });
});

describe('a font', () => {
  const FONT = field('fontFamily', { kind: 'ref', ref: 'font' });
  const input = () => screen.getByLabelText('Font family') as HTMLInputElement;

  it('suggests the names the host offers, takes any other, and ignores spaces alone', () => {
    const src = source();
    render(
      <LiveHost
        source={src}
        fields={[FONT]}
        context={{ unset: 'blank', refs: { font: ['Noto Sans JP', 'BIZ UDMincho'] } }}
      />,
    );
    expect(Array.from(input().list?.options ?? [], (option) => option.value)).toEqual([
      'Noto Sans JP',
      'BIZ UDMincho',
    ]);
    fireEvent.blur(input(), { target: { value: 'gf-lato' } });
    expect(doc()).toBe(source('fontFamily: gf-lato'));
    fireEvent.click(screen.getByRole('button', { name: 'Clear Font family' }));
    expect(doc()).toBe(src);
    fireEvent.blur(input(), { target: { value: '  ' } });
    expect([doc(), input().value]).toEqual([src, '']);
  });

  it.each([undefined, []])('is a text box where the host offers %j', (font) => {
    render(
      <LiveHost source={source()} fields={[FONT]} context={{ unset: 'blank', refs: { font } }} />,
    );
    expect(input().list).toBeNull();
    fireEvent.blur(input(), { target: { value: 'gf-lato' } });
    expect(doc()).toBe(source('fontFamily: gf-lato'));
  });
});

describe('the place of the control', () => {
  it('is below the label for the two pickers and a font, and beside it for everything else', () => {
    const kinds: readonly CatalogField['spec'][] = [
      { kind: 'ref', ref: 'dataKey' },
      { kind: 'ref', ref: 'format' },
      { kind: 'ref', ref: 'font' },
      { kind: 'ref', ref: 'style' },
      { kind: 'text' },
      { kind: 'enum', values: ['a'] },
      { kind: 'length', bounds: {}, units: ['pt'] },
      { kind: 'number', bounds: {} },
      { kind: 'percent' },
      { kind: 'color' },
      { kind: 'boolean' },
      { kind: 'composite', name: 'TextDecoration' },
      { kind: 'composite', name: 'TextCombineUpright' },
    ];
    const place = (spec: CatalogField['spec'], refs?: RefOptions) => {
      const { container, unmount } = render(
        <LiveHost
          source={source()}
          fields={[field('text', spec)]}
          context={{ unset: 'blank', refs }}
        />,
      );
      const beside = container.querySelector('[class*="grid-cols-[5.5rem"]') !== null;
      unmount();
      return beside ? 'beside' : 'below';
    };
    const pickers = { dataKey: DATA_KEYS, format: FORMATS };
    expect(kinds.map((spec) => place(spec, pickers))).toEqual([
      'below',
      'below',
      'below',
      ...Array.from({ length: 10 }, () => 'beside'),
    ]);
    // Without the host's names, a reference is a text box, a font's as wide as with them.
    expect(kinds.slice(0, 3).map((spec) => place(spec))).toEqual(['beside', 'beside', 'below']);
  });

  it('ties the label to the checkbox beside it', () => {
    render(<LiveHost source={source()} fields={[field('lineHeight', { kind: 'boolean' })]} />);
    fireEvent.click(screen.getByText('Line height'));
    expect(doc()).toContain('lineHeight: true');
  });
});

describe('a key the section has no control for', () => {
  const unread = [
    field('bindings', { kind: 'map', entry: [] }),
    field('opacity', { kind: 'opaque' }),
    field('textDecoration', { kind: 'composite', name: 'NoSuchType' }),
  ];

  it('draws nothing while unset', () => {
    const { container } = render(<LiveHost source={source()} fields={unread} />);
    expect(container.querySelectorAll('input, select')).toHaveLength(0);
    expect(screen.queryByText(/can't be shown or changed here/)).toBeNull();
  });

  it('shows a held value on the read-only row', () => {
    render(
      <LiveHost
        source={source('bindings: { a: { key: b } }', 'opacity: 1', 'textDecoration: underline')}
        fields={unread}
      />,
    );
    expect(
      screen.getAllByText("This setting has a value that can't be shown or changed here."),
    ).toHaveLength(3);
    expect(screen.getByText('Merge fields')).toBeTruthy();
  });

  it('has no widget for a map, an opaque node or an unregistered composite', () => {
    expect(unread.map((f) => widgetFor(f.spec))).toEqual([undefined, undefined, undefined]);
  });
});

describe('a text placeholder', () => {
  const [overflowText] = surfaceFields({ kind: 'item', type: 'list' }, COMPOSITES).filter(
    (f) => f.key === 'overflowText',
  );

  it('shows the catalog initial as its placeholder, and writes and removes the line', () => {
    const src = source();
    render(<LiveHost source={src} fields={[overflowText]} context={{ unset: 'initial' }} />);
    const input = screen.getByLabelText("Last line when rows don't fit") as HTMLInputElement;
    expect(input.placeholder).toBe('+{count}');
    fireEvent.blur(input, { target: { value: 'and {count} more' } });
    expect(doc()).toContain('overflowText: and {count} more');
    fireEvent.blur(screen.getByLabelText("Last line when rows don't fit"), {
      target: { value: '' },
    });
    expect(doc()).toBe(src);
  });

  it('shows no field for a line written as a YAML block, and leaves it as it is', () => {
    const src = source('overflowText: |', '  and more');
    render(<LiveHost source={src} fields={[overflowText]} context={{ unset: 'initial' }} />);
    expect(
      screen.getByText("This setting has a value that can't be shown or changed here."),
    ).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    const clear = screen.getByRole('button', { name: "Clear Last line when rows don't fit" });
    fireEvent.focus(clear);
    fireEvent.blur(clear);
    expect(doc()).toBe(src);
    fireEvent.click(clear);
    expect(doc()).toBe(source());
  });

  it('shows no placeholder where the catalog states no initial', () => {
    render(
      <LiveHost
        source={source()}
        fields={[field('text', { kind: 'text' })]}
        context={{ unset: 'initial' }}
      />,
    );
    expect((screen.getByLabelText('Text') as HTMLInputElement).placeholder).toBe('');
  });

  it('shows no placeholder on a surface without initials', () => {
    render(<LiveHost source={source()} fields={[overflowText]} />);
    expect(
      (screen.getByLabelText("Last line when rows don't fit") as HTMLInputElement).placeholder,
    ).toBe('');
  });
});
