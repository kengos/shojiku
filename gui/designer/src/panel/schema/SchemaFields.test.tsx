// The catalog-driven section over a LIVE host, one case per control kind on
// the real catalog's named-style fields: a commit writes exactly its key (one
// changed line), empty removes it, an unchanged blur writes nothing, and undo
// returns the text byte for byte. Values the controls cannot show stay on the
// read-only row and survive edits around them.

import { type CatalogField, surfaceFields } from '@shojiku/designer-core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LiveHost } from '../../testkit/schemaHost';
import { swatchLabel } from '../../testkit/swatchLabel';
import { COMPOSITES } from './composites';
import type { FieldEdit } from './fieldEdit';
import { SchemaFields } from './SchemaFields';

const STYLE = surfaceFields({ kind: 'style' }, COMPOSITES);

function fields(...keys: string[]) {
  return STYLE.filter((field) => keys.includes(field.key));
}

/** A named style `s` holding `body` (two-space indented YAML lines). */
function source(...body: string[]): string {
  return [
    'styles:',
    '  keep: { color: "#123456" } # untouched',
    '  s:',
    ...body.map((l) => `    ${l}`),
  ]
    .concat(['    fontSize: 9', 'sections:', '  body:', '    type: flow', '    items: []', ''])
    .join('\n');
}

function doc(): string {
  return screen.getByTestId('doc').textContent ?? '';
}

/** The lines of the document that differ from `before`, either side. */
function changed(before: string): string[] {
  const now = doc().split('\n');
  const was = before.split('\n');
  return [...now.filter((l) => !was.includes(l)), ...was.filter((l) => !now.includes(l))];
}

function blur(label: string, text: string) {
  const input = screen.getByLabelText(label) as HTMLInputElement;
  fireEvent.blur(input, { target: { value: text } });
}

/** The controls on the read-only row named `label`. */
function controlsOn(label: string): Element[] {
  const row = screen.getByRole('group', { name: label });
  return Array.from(row.querySelectorAll('input, select, button'));
}

describe('an enum key', () => {
  it('writes the picked spelling, removes the key on the unset row, and undoes byte for byte', () => {
    const src = source('lineBreak: normal');
    render(<LiveHost source={src} fields={fields('lineBreak')} />);
    const select = screen.getByLabelText('Line-break rules') as HTMLSelectElement;
    expect(select.value).toBe('normal');
    expect(screen.getByRole('option', { name: '(default)' })).toBeTruthy();
    fireEvent.change(select, { target: { value: 'strict' } });
    expect(changed(src)).toEqual(['    lineBreak: strict', '    lineBreak: normal']);
    fireEvent.change(select, { target: { value: '' } });
    expect(doc()).not.toContain('lineBreak');
    fireEvent.click(screen.getByText('undo'));
    fireEvent.click(screen.getByText('undo'));
    expect(doc()).toBe(src);
  });

  it('shows an out-of-set value as its own spelling and keeps it through another edit', () => {
    const src = source('lineBreak: auto');
    render(<LiveHost source={src} fields={fields('lineBreak', 'verticalAlign')} />);
    expect((screen.getByLabelText('Line-break rules') as HTMLSelectElement).value).toBe('auto');
    expect(screen.getByRole('option', { name: 'auto' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Vertical alignment'), { target: { value: 'middle' } });
    expect(changed(src)).toEqual(['    verticalAlign: middle']);
  });

  it.each([
    [
      'lineBreak',
      'Line-break rules',
      ['normal', 'anywhere'],
      ['normal', 'strict', 'loose', 'anywhere'],
    ],
    ['borderStyle', 'Border type', ['solid', 'double'], ['solid', 'double', 'dashed', 'dotted']],
    [
      'textOverflow',
      'Text overflow',
      ['visible', 'shrink', 'ellipsis'],
      ['visible', 'shrink', 'ellipsis', 'clip'],
    ],
  ])('offers for %s only the values the engine supports', (key, label, supported, all) => {
    const offered = (capabilities?: readonly string[], ...body: string[]) => {
      const { unmount } = render(
        <LiveHost
          source={source(...body)}
          fields={fields(key)}
          context={{ unset: 'blank', capabilities }}
        />,
      );
      const { options, value } = screen.getByLabelText(label) as HTMLSelectElement;
      unmount();
      // The known choices in the order offered; one the engine adds is left aside.
      const values = Array.from(options, (option) => option.value);
      return { options: values.filter((one) => one === '' || all.includes(one)), value };
    };
    expect(offered([`style.${key}`])).toEqual({ options: ['', ...supported], value: '' });
    expect(offered()).toEqual({ options: ['', ...all], value: '' });
    // A value the file already has stays on the list, so the field can show it.
    const [late] = all.filter((value) => !supported.includes(value));
    expect(offered([`style.${key}`], `${key}: ${late}`)).toEqual({
      options: ['', ...supported, late],
      value: late,
    });
  });

  it('names the initial value in the unset row where the surface shows initials', () => {
    render(
      <LiveHost source={source()} fields={fields('lineBreak')} context={{ unset: 'initial' }} />,
    );
    expect(screen.getByRole('option', { name: 'Standard (not set)' })).toBeTruthy();
  });

  it('shows a value of the wrong shape on the read-only row and keeps it through another edit', () => {
    const src = source('lineBreak: 3');
    const edits: FieldEdit[] = [];
    render(<LiveHost source={src} fields={fields('lineBreak', 'verticalAlign')} edits={edits} />);
    expect(controlsOn('Line-break rules')).toEqual([]);
    expect(
      screen.getByText("This setting has a value that can't be shown or changed here."),
    ).toBeTruthy();
    expect(screen.getByText('You can edit it in the template file (YAML).')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Vertical alignment'), { target: { value: 'bottom' } });
    expect(edits).toEqual([{ keys: ['verticalAlign'], value: 'bottom' }]);
    expect(changed(src)).toEqual(['    verticalAlign: bottom']);
  });

  it('shows an authored empty string on the read-only row rather than as unset', () => {
    render(
      <LiveHost
        source={source("lineBreak: ''", "borderColor: ''", "textCombineUpright: ''")}
        fields={fields('lineBreak', 'borderColor', 'textCombineUpright')}
      />,
    );
    expect(controlsOn('Line-break rules')).toEqual([]);
    expect(controlsOn('Border color')).toEqual([]);
    expect(controlsOn('Horizontal in vertical')).toEqual([]);
    // Not a per-side map, so not the border sentence.
    expect(
      screen.getAllByText("This setting has a value that can't be shown or changed here."),
    ).toHaveLength(3);
  });

  it('shows a value with no display, or one that would not author it back on the read-only row', () => {
    const cases: readonly [string, string][] = [
      ['textDecoration', 'overline'],
      ['textDecoration', '5'],
      ['opacity', '2'],
      ['opacity', "'40%'"],
      ['opacity', 'true'],
      ['letterSpacing', '5000'],
      ['borderColor', "'#ABC'"],
      ['borderWidth', '[1, 2]'],
    ];
    for (const [key, value] of cases) {
      const { unmount } = render(
        <LiveHost source={source(`${key}: ${value}`)} fields={fields(key)} />,
      );
      // An array is not a per-side map, so none of these gets the border sentence.
      expect(
        screen.getByText("This setting has a value that can't be shown or changed here."),
      ).toBeTruthy();
      unmount();
    }
  });
});

describe('a length key', () => {
  it('writes a bare number, keeps a unit, removes on empty, and writes nothing on an unchanged blur', () => {
    const src = source('letterSpacing: 2');
    const edits: FieldEdit[] = [];
    render(<LiveHost source={src} fields={fields('letterSpacing')} edits={edits} />);
    blur('Letter spacing', '2');
    expect(edits).toEqual([]);
    blur('Letter spacing', '3');
    expect(changed(src)).toEqual(['    letterSpacing: 3', '    letterSpacing: 2']);
    blur('Letter spacing', '0.5mm');
    expect(doc()).toContain('letterSpacing: 0.5mm');
    blur('Letter spacing', '');
    expect(doc()).not.toContain('letterSpacing');
    fireEvent.click(screen.getByText('undo'));
    fireEvent.click(screen.getByText('undo'));
    fireEvent.click(screen.getByText('undo'));
    expect(doc()).toBe(src);
  });

  it('refuses an entry past the catalog bound and steps by one point, keeping the decimals', () => {
    const src = source('borderRadius: 2.25');
    render(<LiveHost source={src} fields={fields('borderRadius', 'letterSpacing')} />);
    blur('Letter spacing', '5000');
    expect(doc()).toBe(src);
    // The refused entry does not stay on screen over the document.
    expect((screen.getByLabelText('Letter spacing') as HTMLInputElement).value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Increase Corner radius' }));
    expect(changed(src)).toEqual(['    borderRadius: 3.25', '    borderRadius: 2.25']);
  });

  it.each([
    ['borderRadius', 'Corner radius', '1.0000001', '0'],
    ['borderRadius', 'Corner radius', '1.0000001pt', '0pt'],
    ['letterSpacing', 'Letter spacing', '0.50000001', '0'],
  ])('steps a %s just above one step down to zero (%s %s)', (key, label, value, written) => {
    const src = source(`${key}: ${value}`);
    render(<LiveHost source={src} fields={fields(key)} />);
    fireEvent.click(screen.getByRole('button', { name: `Decrease ${label}` }));
    expect(changed(src)).toEqual([`    ${key}: ${written}`, `    ${key}: ${value}`]);
  });

  it('refuses a radius past the size the engine drops a length at, and takes that size', () => {
    const src = source('borderRadius: 4');
    render(<LiveHost source={src} fields={fields('borderRadius')} />);
    blur('Corner radius', '1000001');
    blur('Corner radius', '1000001pt');
    expect(doc()).toBe(src);
    blur('Corner radius', '1000000');
    expect(changed(src)).toEqual(['    borderRadius: 1000000', '    borderRadius: 4']);
  });

  it.each([
    ['a negative radius', '-3'],
    ['a radius past the size of a length', '1000001'],
  ])('shows %s read-only, and × removes exactly its line', (_, radius) => {
    const src = source(`borderRadius: ${radius}`);
    render(<LiveHost source={src} fields={fields('borderRadius')} />);
    expect(controlsOn('Corner radius')).toEqual([]);
    expect(
      screen.getByText("This setting has a value that can't be shown or changed here."),
    ).toBeTruthy();
    expect(doc()).toBe(src);
    fireEvent.click(screen.getByRole('button', { name: 'Clear Corner radius' }));
    expect(doc()).toBe(src.replace(`    borderRadius: ${radius}\n`, ''));
  });

  it('edits a percentage radius, which has nothing to step by', () => {
    const src = source('borderRadius: 50%');
    render(<LiveHost source={src} fields={fields('borderRadius')} />);
    expect((screen.getByLabelText('Corner radius') as HTMLInputElement).value).toBe('50%');
    for (const name of ['Increase Corner radius', 'Decrease Corner radius']) {
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true);
    }
    blur('Corner radius', '-5%');
    expect(doc()).toBe(src);
    blur('Corner radius', '25%');
    expect(changed(src)).toEqual(['    borderRadius: 25%', '    borderRadius: 50%']);
  });

  it('shows a radius of a negative em read-only', () => {
    const src = source('borderRadius: -2em');
    render(<LiveHost source={src} fields={fields('borderRadius')} />);
    expect(controlsOn('Corner radius')).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Clear Corner radius' }));
    expect(doc()).toBe(src.replace('    borderRadius: -2em\n', ''));
  });

  it('writes an em length as typed, refuses a percentage and other text, and stops at the bound', () => {
    const src = source('letterSpacing: 1000');
    render(<LiveHost source={src} fields={fields('letterSpacing')} />);
    blur('Letter spacing', 'wide');
    // The engine refuses `%` on this key at parse, which would fail the template.
    blur('Letter spacing', '50%');
    fireEvent.click(screen.getByRole('button', { name: 'Increase Letter spacing' }));
    expect(doc()).toBe(src);
    blur('Letter spacing', '2em');
    expect(changed(src)).toEqual(['    letterSpacing: 2em', '    letterSpacing: 1000']);
  });
});

describe('a length at its upper bound', () => {
  it('still steps down', () => {
    const src = source('letterSpacing: 1000');
    render(<LiveHost source={src} fields={fields('letterSpacing')} />);
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Letter spacing' }));
    expect(changed(src)).toEqual(['    letterSpacing: 999.5', '    letterSpacing: 1000']);
  });
});

describe('the ▲▼ of an empty field', () => {
  const step = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

  it('start a length without an initial value at 0 and show its unit', () => {
    const src = source();
    render(<LiveHost source={src} fields={fields('borderRadius')} />);
    expect(screen.getByText('pt')).toBeTruthy();
    expect(screen.getByText(/mm/)).toBeTruthy();
    step('Decrease Corner radius');
    expect(doc()).toBe(src);
    step('Increase Corner radius');
    expect(changed(src)).toEqual(['    borderRadius: 1']);
    step('Decrease Corner radius');
    expect(changed(src)).toEqual(['    borderRadius: 0']);
  });

  it('start at the initial value where the surface does not show it', () => {
    const src = source();
    render(<LiveHost source={src} fields={fields('borderWidth', 'letterSpacing', 'lineHeight')} />);
    step('Increase Border width');
    step('Decrease Letter spacing');
    step('Increase Line height');
    expect(changed(src)).toEqual([
      '    borderWidth: 0.5',
      '    letterSpacing: -0.5',
      '    lineHeight: 1.5',
    ]);
  });

  it.each([
    ['minimum', { minimum: 5 }],
    ['exclusiveMinimum', { exclusiveMinimum: 5 }],
  ])('start at the lower bound where 0 is below it (%s)', (_, bounds) => {
    const src = source();
    const [radius] = fields('borderRadius');
    const spec = { kind: 'length', bounds, units: ['pt'] } as const;
    render(<LiveHost source={src} fields={[{ ...radius, spec }]} />);
    step('Decrease Corner radius');
    expect(doc()).toBe(src);
    step('Increase Corner radius');
    expect(changed(src)).toEqual(['    borderRadius: 6']);
  });

  it.each([
    ['below a bound that is not 0, from the bound as a bare number', '1mm', '6'],
    ['at the bound, from itself in its unit', '5pt', '6pt'],
  ])('start a length %s', (_, initial, written) => {
    const [radius] = fields('borderRadius');
    const spec = { kind: 'length', bounds: { minimum: 5 }, units: ['pt'] } as const;
    const src = source();
    render(<LiveHost source={src} fields={[{ ...radius, initial, spec }]} />);
    step('Increase Corner radius');
    expect(changed(src)).toEqual([`    borderRadius: ${written}`]);
  });

  it('step an unset field that shows a value over the largest from the largest, and stop there', () => {
    const [radius] = fields('borderRadius');
    const spec = { kind: 'length', bounds: { minimum: 0, maximum: 9 }, units: ['pt'] } as const;
    const src = source();
    render(<LiveHost source={src} fields={[{ ...radius, initial: '20', spec }]} />);
    const up = screen.getByRole<HTMLButtonElement>('button', { name: 'Increase Corner radius' });
    expect(up.disabled).toBe(true);
    step('Decrease Corner radius');
    expect(changed(src)).toEqual(['    borderRadius: 8']);
    expect(up.disabled).toBe(false);
  });

  it('show % on an empty percentage', () => {
    render(<LiveHost source={source()} fields={fields('opacity')} />);
    expect(screen.getByText('%')).toBeTruthy();
  });

  it('show pt on a number of points, and offer no other unit', () => {
    const src = source();
    render(<LiveHost source={src} fields={fields('borderWidth')} />);
    expect(screen.getByText('pt')).toBeTruthy();
    expect(screen.queryByText(/mm/)).toBeNull();
    blur('Border width', '2mm');
    expect(doc()).toBe(src);
  });

  it('show no unit on a plain number', () => {
    render(<LiveHost source={source()} fields={fields('lineHeight')} />);
    expect(screen.queryByText('pt')).toBeNull();
  });
});

describe('a number and a percent key', () => {
  it('writes a number within its bounds', () => {
    const src = source();
    render(<LiveHost source={src} fields={fields('lineHeight')} />);
    blur('Line height', '1.6');
    expect(changed(src)).toEqual(['    lineHeight: 1.6']);
    blur('Line height', '-1');
    expect(changed(src)).toEqual(['    lineHeight: 1.6']);
  });

  it('shows a fraction as a percentage and writes the typed percentage as a fraction', () => {
    const src = source('opacity: 0.4');
    render(<LiveHost source={src} fields={fields('opacity')} />);
    expect((screen.getByLabelText('Opacity') as HTMLInputElement).value).toBe('40');
    blur('Opacity', '65');
    expect(changed(src)).toEqual(['    opacity: 0.65', '    opacity: 0.4']);
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Opacity' }));
    expect(doc()).toContain('opacity: 0.55');
    blur('Opacity', 'abc');
    expect(doc()).toContain('opacity: 0.55');
  });

  it('shows a fraction it cannot write as a plain percentage on the read-only row', () => {
    render(<LiveHost source={source('opacity: 1e-7')} fields={fields('opacity')} />);
    expect(controlsOn('Opacity')).toEqual([]);
    expect(
      screen.getByText("This setting has a value that can't be shown or changed here."),
    ).toBeTruthy();
  });

  it('steps an unset percentage down from fully opaque and not past 100', () => {
    const src = source();
    render(<LiveHost source={src} fields={fields('opacity')} context={{ unset: 'initial' }} />);
    expect((screen.getByLabelText('Opacity') as HTMLInputElement).placeholder).toBe('100');
    fireEvent.click(screen.getByRole('button', { name: 'Increase Opacity' }));
    expect(doc()).toBe(src);
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Opacity' }));
    expect(changed(src)).toEqual(['    opacity: 0.9']);
  });
});

describe('a key that also takes a per-side map', () => {
  it('edits the one-value form with the scalar arm control', () => {
    const src = source('borderWidth: 1');
    render(<LiveHost source={src} fields={fields('borderWidth', 'borderStyle')} />);
    blur('Border width', '2');
    expect(changed(src)).toEqual(['    borderWidth: 2', '    borderWidth: 1']);
    fireEvent.change(screen.getByLabelText('Border type'), { target: { value: 'dashed' } });
    expect(screen.getByRole('option', { name: 'Dashed' })).toBeTruthy();
    expect(doc()).toContain('borderStyle: dashed');
  });

  it('shows a per-side map read-only and keeps it through an edit of another key', () => {
    const src = source('borderWidth: { top: 1, bottom: 2 }');
    render(<LiveHost source={src} fields={fields('borderWidth', 'borderRadius')} />);
    expect(controlsOn('Border width')).toEqual([]);
    expect(
      screen.getByText("Each side has its own border. This can't be changed here."),
    ).toBeTruthy();
    blur('Corner radius', '3');
    expect(changed(src)).toEqual(['    borderRadius: 3']);
  });

  it('picks a border colour from a swatch, names it, and clears it', () => {
    const src = source();
    render(<LiveHost source={src} fields={fields('borderColor')} />);
    fireEvent.click(screen.getByRole('button', { name: 'Border color' }));
    expect(screen.getByText('Point at a color to read its name')).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: swatchLabel('#b91c1c') }));
    expect(changed(src)).toEqual(['    borderColor: "#b91c1c"']);
    expect(screen.getByText(swatchLabel('#b91c1c'))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Border color' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Clear' }));
    expect(doc()).toBe(src);
  });
});

describe('the composites', () => {
  it('edits a written none as two empty boxes', () => {
    const src = source('textDecoration: none');
    render(<LiveHost source={src} fields={fields('textDecoration')} />);
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(boxes.map((box) => box.checked)).toEqual([false, false]);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Underline' }));
    expect(changed(src)).toEqual(['    textDecoration: underline', '    textDecoration: none']);
  });

  it('ticks the two decoration lines into one value, and clearing both removes the key', () => {
    const src = source();
    render(<LiveHost source={src} fields={fields('textDecoration')} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Underline' }));
    expect(changed(src)).toEqual(['    textDecoration: underline']);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Strikethrough' }));
    expect(doc()).toContain('textDecoration: underline line_through');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Underline' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Strikethrough' }));
    expect(doc()).toBe(src);
  });

  it('reads the reversed two-line spelling as both lines', () => {
    render(
      <LiveHost
        source={source('textDecoration: line_through underline')}
        fields={fields('textDecoration')}
      />,
    );
    expect((screen.getByRole('checkbox', { name: 'Underline' }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect(
      (screen.getByRole('checkbox', { name: 'Strikethrough' }) as HTMLInputElement).checked,
    ).toBe(true);
  });

  it('keeps one line at a time against an engine without the combined value', () => {
    const src = source('textDecoration: underline line_through');
    render(
      <LiveHost
        source={src}
        fields={fields('textDecoration')}
        context={{ unset: 'blank', capabilities: ['style.textDecoration'] }}
      />,
    );
    // Unticking keeps the other line.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Underline' }));
    expect(doc()).toContain('textDecoration: line_through');
    // Ticking clears the other line.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Underline' }));
    expect(doc()).toContain('textDecoration: underline\n');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Strikethrough' }));
    expect(doc()).toContain('textDecoration: line_through\n');
  });

  it('writes tate-chu-yoko digits as the map and removes it on the unset row', () => {
    const src = source();
    render(<LiveHost source={src} fields={fields('textCombineUpright')} />);
    const select = screen.getByLabelText('Horizontal in vertical');
    fireEvent.change(select, { target: { value: 'digits2' } });
    expect(doc()).toContain('textCombineUpright:\n      digits: 2');
    fireEvent.change(select, { target: { value: 'all' } });
    expect(changed(src)).toEqual(['    textCombineUpright: all']);
    fireEvent.change(select, { target: { value: '' } });
    expect(doc()).toBe(src);
  });

  it('says that an unparseable tate-chu-yoko value cannot be shown, and × removes it', () => {
    const src = source();
    render(
      <LiveHost
        source={source('textCombineUpright: { digits: x }')}
        fields={fields('textCombineUpright')}
      />,
    );
    const row = screen.getByRole('group', { name: 'Horizontal in vertical' });
    expect(row.textContent).toContain("can't be shown or changed here");
    fireEvent.click(screen.getByRole('button', { name: 'Clear Horizontal in vertical' }));
    expect(doc()).toBe(src);
    expect((screen.getByLabelText('Horizontal in vertical') as HTMLSelectElement).value).toBe('');
  });
});

describe('text', () => {
  it('writes free text, removes on empty, and leaves a number it shows alone', () => {
    const src = source('fontFamily: 12');
    const edits: FieldEdit[] = [];
    render(<LiveHost source={src} fields={fields('fontFamily')} edits={edits} />);
    blur('Font family', '12');
    expect(edits).toEqual([]);
    blur('Font family', 'Noto Serif JP');
    expect(changed(src)).toEqual(['    fontFamily: Noto Serif JP', '    fontFamily: 12']);
    blur('Font family', ' ');
    expect(doc()).not.toContain('fontFamily');
  });

  it('never clears a required key: an emptied entry reports nothing, a new one writes', () => {
    const src = source('fontFamily: Lato');
    const edits: FieldEdit[] = [];
    const required = fields('fontFamily').map((field) => ({ ...field, required: true }));
    render(<LiveHost source={src} fields={required} edits={edits} />);
    blur('Font family', ' ');
    expect(edits).toEqual([]);
    expect(doc()).toBe(src);
    blur('Font family', 'Noto Serif JP');
    expect(changed(src)).toEqual(['    fontFamily: Noto Serif JP', '    fontFamily: Lato']);
  });
});

describe('a key without effect', () => {
  const without = (key: string) => ({ ...fields(key)[0], editable: false });

  it('has a row for its value only, and keeps it through an edit beside it', () => {
    const src = source('lineBreak: strict');
    render(
      <LiveHost
        source={src}
        fields={[without('lineBreak'), without('opacity'), ...fields('letterSpacing')]}
      />,
    );
    const row = screen.getByRole('group', {
      name: 'Line-break rules',
      description: 'This setting has no effect here.',
    });
    expect(row.textContent).toBe('Strict');
    expect(screen.queryByText('Opacity')).toBeNull();
    blur('Letter spacing', '1');
    expect(changed(src)).toEqual(['    letterSpacing: 1']);
    fireEvent.click(screen.getByRole('button', { name: 'Clear Line-break rules' }));
    expect(changed(src)).toEqual(['    letterSpacing: 1', '    lineBreak: strict']);
    expect(document.activeElement).toBe(screen.getByLabelText('Letter spacing'));
  });
});

describe('layout', () => {
  /** The labels in each row that places its control beside the label. */
  function rows(container: HTMLElement): (string | null)[][] {
    return Array.from(container.querySelectorAll('[class*="grid-cols-[5.5rem"]'), (row) =>
      Array.from(row.querySelectorAll('label'), (label) => label.textContent),
    );
  }

  it('puts one field per row, in the order given', () => {
    const [letterSpacing, opacity, writingMode] = fields('letterSpacing', 'opacity', 'writingMode');
    const { container } = render(
      <LiveHost source={source()} fields={[opacity, letterSpacing, writingMode]} />,
    );
    expect(rows(container)).toEqual([['Opacity'], ['Letter spacing'], ['Writing direction']]);
    expect(
      Array.from(container.querySelectorAll('input, select'), (control) => control.id),
    ).toEqual(
      ['Opacity', 'Letter spacing', 'Writing direction'].map(
        (label) => screen.getByLabelText(label).id,
      ),
    );
    expect(container.querySelector('.border-t')).toBeNull();
  });

  it('draws the blocks a layout makes of the fields that have a row', () => {
    const bindings: CatalogField = {
      ...fields('opacity')[0],
      key: 'bindings',
      spec: { kind: 'map', entry: [] },
    };
    const asked: string[][] = [];
    const { container } = render(
      <LiveHost
        source={source('opacity: 0.5', 'writingMode: vertical_rl')}
        fields={[...fields('writingMode', 'opacity', 'letterSpacing'), bindings]}
        section={(props) => (
          <SchemaFields
            {...props}
            layout={(shown) => {
              asked.push(shown.map((field) => field.key));
              const [letterSpacing, opacity, writingMode] = shown;
              return [
                { titleKey: 'panel.itemSection.text.title', fields: [opacity, letterSpacing] },
                { ruled: true, fields: [writingMode] },
              ];
            }}
          />
        )}
      />,
    );
    expect(asked[0]).toEqual(['letterSpacing', 'opacity', 'writingMode']);
    expect(rows(container)).toEqual([['Opacity'], ['Letter spacing'], ['Writing direction']]);
    const [first, second] = Array.from(
      container.querySelectorAll('[data-field-row]:first-of-type'),
      (row) => row.parentElement as HTMLElement,
    );
    expect(first.firstElementChild?.textContent).toBe('Text');
    expect(first.className).toBe('');
    expect(second.className).toContain('border-t');
    expect(second.firstElementChild?.hasAttribute('data-field-row')).toBe(true);
  });

  it('names the two decoration boxes and a colour swatch as groups', () => {
    render(<LiveHost source={source()} fields={fields('textDecoration', 'borderColor')} />);
    const lines = screen.getByRole('group', { name: 'Underline & strikethrough' });
    expect(within(lines).getAllByRole('checkbox')).toHaveLength(2);
    const color = screen.getByRole('group', { name: 'Border color' });
    expect(within(color).getByRole('button', { name: 'Border color' })).toBeTruthy();
  });

  it('puts a value it cannot show below its label, over the whole width', () => {
    const { container } = render(
      <LiveHost source={source('lineBreak: 3')} fields={fields('lineBreak', 'opacity')} />,
    );
    expect(rows(container)).toEqual([['Opacity']]);
    const row = screen.getByRole('group', { name: 'Line-break rules' });
    expect(row.textContent).toBe(
      "This setting has a value that can't be shown or changed here.You can edit it in the template file (YAML).",
    );
  });
});
