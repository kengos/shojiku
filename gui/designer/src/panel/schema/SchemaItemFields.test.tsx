// The section on an item, over a real editor: an unset field shows the value the
// item renders with and says where it comes from, a line of a named style can be
// taken off one item and put back, and a source opens where it is edited.

import { surfaceFields } from '@shojiku/designer-core';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ItemHost } from '../../testkit/schemaHost';
import { swatchLabel } from '../../testkit/swatchLabel';
import { COMPOSITES } from './composites';
import type { FieldEdit } from './fieldEdit';

const STYLE = surfaceFields({ kind: 'style' }, COMPOSITES);

function fields(...keys: string[]) {
  return STYLE.filter((field) => keys.includes(field.key));
}

/** A text in the named style `s`, in a container, under document defaults. */
function source({
  own = [],
  named = [],
  container = [],
  defaults = [],
}: Partial<Record<'own' | 'named' | 'container' | 'defaults', string[]>>): string {
  const map = (indent: string, lines: string[]) => lines.map((line) => indent + line);
  return [
    'defaults:',
    '  style:',
    '    textAlign: left',
    ...map('    ', defaults),
    'styles:',
    '  s:',
    '    textAlign: left',
    ...map('    ', named),
    'sections:',
    '  body:',
    '    type: flow',
    '    items:',
    '      - type: container',
    '        style:',
    '          textAlign: left',
    ...map('          ', container),
    '        items:',
    '          - type: text',
    '            text: a',
    '            styleNames: [ s ]',
    '            style:',
    '              # a comment the section must keep',
    '              textAlign: center',
    ...map('              ', own),
    '',
  ].join('\n');
}

function doc(): string {
  return screen.getByTestId('doc').textContent ?? '';
}

function input(label: string): HTMLInputElement {
  return screen.getByLabelText(label) as HTMLInputElement;
}

/** What a screen reader says of the control after its name and value; `null`
 * where nothing describes it. */
function described(label: string): string | null {
  const id = input(label).getAttribute('aria-describedby');
  return id === null
    ? null
    : Array.from(
        document.getElementById(id)?.querySelectorAll('p') ?? [],
        (line) => line.textContent,
      ).join(' | ');
}

const boxes = () =>
  (screen.getAllByRole('checkbox') as HTMLInputElement[]).map((box) => box.checked);

describe('the lines of a named style', () => {
  it('come off one item with textDecoration: none, and back by clearing it', () => {
    const src = source({ named: ['textDecoration: underline'] });
    const edits: FieldEdit[] = [];
    render(<ItemHost source={src} fields={fields('textDecoration')} edits={edits} />);
    const row = { name: 'Underline & strikethrough', description: 'From style "s"' };
    expect(screen.getByRole('group', row)).toBeTruthy();
    expect(boxes()).toEqual([true, false]);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Underline' }));
    expect(doc()).toBe(
      source({ named: ['textDecoration: underline'], own: ['textDecoration: none'] }),
    );
    expect(boxes()).toEqual([false, false]);
    expect(screen.queryByText('From style "s"')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Clear Underline & strikethrough' }));
    expect(doc()).toBe(src);
    expect(boxes()).toEqual([true, false]);
    // Ticking the box again leaves what the style draws, so it writes no key either.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Underline' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Underline' }));
    expect(doc()).toBe(src);
    expect(edits.map((edit) => edit.value)).toEqual(['none', undefined, 'none', undefined]);
  });
});

describe('an unset field', () => {
  it('shows a value of the style, the container and the defaults, and names each', () => {
    render(
      <ItemHost
        source={source({
          named: ['fontWeight: bold', 'opacity: 0.5'],
          container: ['fontSize: 12'],
          defaults: ['lineHeight: 1.6'],
        })}
        fields={fields('fontWeight', 'opacity', 'fontSize', 'lineHeight')}
      />,
    );
    const weight = screen.getByLabelText('Weight') as HTMLSelectElement;
    expect([weight.value, weight.options[0].textContent]).toEqual(['', 'Bold (not set)']);
    expect(
      ['Font size', 'Line height', 'Opacity'].map((label) => input(label).placeholder),
    ).toEqual(['12', '1.6', '50']);
    expect(['Weight', 'Font size', 'Line height', 'Opacity'].map(described)).toEqual([
      'From style "s"',
      'Value when not set: 12 | Inherited from the level above',
      'Value when not set: 1.6 | From document defaults',
      'Value when not set: 50 | From style "s"',
    ]);
  });

  it('leaves a choice empty over one for each side, and says so', () => {
    render(
      <ItemHost
        source={source({ named: ['borderStyle: { top: dashed }'] })}
        fields={fields('borderStyle')}
      />,
    );
    const kind = screen.getByLabelText('Border type') as HTMLSelectElement;
    expect([kind.value, kind.options[0].textContent]).toEqual(['', '']);
    expect(described('Border type')).toBe('From style "s" (each side has its own border)');
    fireEvent.change(kind, { target: { value: 'dotted' } });
    expect(kind.value).toBe('dotted');
    // The note has gone, so the row that removes the value says what it does.
    expect(kind.options[0].textContent).toBe('Not set');
  });

  it('shows a value the engine starts at, and names no source', () => {
    render(
      <ItemHost
        source={source({})}
        fields={fields('letterSpacing', 'verticalAlign', 'fontFamily', 'borderRadius')}
        floor={{ fontFamily: 'biz-udp-gothic' }}
      />,
    );
    const labels = ['Letter spacing', 'Font family', 'Corner radius'];
    expect(labels.map((label) => input(label).placeholder)).toEqual(['0', 'biz-udp-gothic', '']);
    expect([...labels, 'Vertical alignment'].map(described)).toEqual([
      'Value when not set: 0',
      'Value when not set: biz-udp-gothic',
      null,
      null,
    ]);
    expect(screen.getByRole('option', { name: 'Top (not set)' })).toBeTruthy();
    expect(screen.queryByText(/^(From|Inherited)/)).toBeNull();
  });

  it('steps from the value it shows, and not over a relative length', () => {
    const at = { container: ['fontSize: 12', 'letterSpacing: 2em'], named: ['opacity: 0.5'] };
    render(
      <ItemHost source={source(at)} fields={fields('fontSize', 'letterSpacing', 'opacity')} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Increase Font size' }));
    expect(doc()).toBe(source({ ...at, own: ['fontSize: 13'] }));
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Opacity' }));
    expect(doc()).toBe(source({ ...at, own: ['fontSize: 13', 'opacity: 0.4'] }));
    expect(input('Letter spacing').placeholder).toBe('2em');
    for (const name of ['Increase Letter spacing', 'Decrease Letter spacing']) {
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true);
    }
  });

  it('steps from 0 over a radius the engine ignores, and keeps the unit of one at 0', () => {
    const negative = { named: ['borderRadius: -3'] };
    const { unmount } = render(
      <ItemHost source={source(negative)} fields={fields('borderRadius')} />,
    );
    expect(input('Corner radius').placeholder).toBe('-3');
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Corner radius' }));
    expect(doc()).toBe(source(negative));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Corner radius' }));
    expect(doc()).toBe(source({ ...negative, own: ['borderRadius: 1'] }));
    unmount();
    const zero = { named: ['borderRadius: 0mm'] };
    render(<ItemHost source={source(zero)} fields={fields('borderRadius')} />);
    expect(screen.queryByText('pt')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Increase Corner radius' }));
    expect(doc()).toBe(source({ ...zero, own: ['borderRadius: 0.4mm'] }));
  });

  it('steps a percentage off either end, and not from a text that is no percentage', () => {
    const enabled = (opacity: string) => {
      const { unmount } = render(
        <ItemHost source={source({ named: [`opacity: ${opacity}`] })} fields={fields('opacity')} />,
      );
      const button = screen.getByRole('button', { name: 'Increase Opacity' }) as HTMLButtonElement;
      unmount();
      return !button.disabled;
    };
    expect(['0', '1', "'40%'"].map(enabled)).toEqual([true, true, false]);
  });

  it('writes a value picked or typed that the style already gives', () => {
    const at = { named: ['fontWeight: bold', 'letterSpacing: 2'] };
    render(<ItemHost source={source(at)} fields={fields('fontWeight', 'letterSpacing')} />);
    fireEvent.change(screen.getByLabelText('Weight'), { target: { value: 'bold' } });
    fireEvent.blur(input('Letter spacing'), { target: { value: '2' } });
    expect(doc()).toBe(source({ ...at, own: ['fontWeight: bold', 'letterSpacing: 2'] }));
  });

  it('draws the swatch of a colour, and writes out one it cannot draw', () => {
    const at = (color: string) => source({ named: [`color: ${color}`] });
    const { unmount } = render(<ItemHost source={at("'#b91c1c'")} fields={fields('color')} />);
    expect(
      screen.getByRole('group', { name: 'Color', description: 'From style "s"' }).textContent,
    ).toContain(swatchLabel('#b91c1c'));
    unmount();
    render(<ItemHost source={at('blue')} fields={fields('color')} />);
    expect(
      screen.getByRole('group', { name: 'Color', description: 'From style "s" (blue)' })
        .textContent,
    ).toBe('Not set');
  });

  it('says nothing about a value under one the item sets', () => {
    render(
      <ItemHost
        source={source({ named: ['fontSize: 12'], own: ['fontSize: 9'] })}
        fields={fields('fontSize')}
      />,
    );
    expect(input('Font size').value).toBe('9');
    expect(described('Font size')).toBeNull();
    expect(screen.queryByText('From style "s"')).toBeNull();
  });
});

describe('the source of a value', () => {
  it('opens the styles or the document defaults, after the controls of its row', () => {
    const onSource = vi.fn();
    render(
      <ItemHost
        source={source({ named: ['letterSpacing: 2'], defaults: ['lineHeight: 1.6'] })}
        fields={fields('letterSpacing', 'lineHeight')}
        onSource={onSource}
      />,
    );
    expect(
      screen.getAllByRole('button').map((button) => button.getAttribute('aria-label')),
    ).toEqual([
      'Increase Letter spacing',
      'Decrease Letter spacing',
      'From style "s", Document settings',
      'Increase Line height',
      'Decrease Line height',
      'From document defaults, Document settings',
    ]);
    expect(
      screen.getByRole('textbox', {
        name: 'Letter spacing',
        description: 'Value when not set: 2 From style "s"',
      }),
    ).toBeTruthy();
    fireEvent.click(screen.getByText('From style "s"'));
    fireEvent.click(screen.getByText('From document defaults'));
    expect(onSource.mock.calls).toEqual([['styles'], ['defaults']]);
  });
});

describe('the ▲▼ over an inherited length below a bound of 0', () => {
  it('start from 0 in the same unit', () => {
    const src = source({ named: ['borderRadius: -3mm'] });
    render(<ItemHost source={src} fields={fields('borderRadius')} />);
    expect(input('Corner radius').placeholder).toBe('-3mm');
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Corner radius' }));
    expect(doc()).toBe(src);
    fireEvent.click(screen.getByRole('button', { name: 'Increase Corner radius' }));
    expect(doc()).toBe(source({ named: ['borderRadius: -3mm'], own: ['borderRadius: 0.4mm'] }));
  });
});
