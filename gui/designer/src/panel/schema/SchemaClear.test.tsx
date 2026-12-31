// The button that removes a set key, over the live and the draft host: which
// rows have it, that it removes exactly its line and undo brings it back in one
// step, and where the focus goes once the button is gone.

import { type CatalogField, surfaceFields } from '@shojiku/designer-core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DraftHost, LiveHost } from '../../testkit/schemaHost';
import { COMPOSITES } from './composites';
import type { FieldEdit } from './fieldEdit';
import { SchemaDisclosure } from './SchemaDisclosure';
import type { SchemaContext } from './widgetTypes';

const STYLE = surfaceFields({ kind: 'style' }, COMPOSITES);

function fields(...keys: string[]) {
  return STYLE.filter((field) => keys.includes(field.key));
}

function field(key: string, spec: CatalogField['spec'], required = false): CatalogField {
  return {
    key,
    spec,
    needs: [],
    condition: undefined,
    inert: [],
    below: [],
    required,
    initial: undefined,
  };
}

/** A named style `s` holding `body`, around keys the section must keep. */
function source(...body: string[]): string {
  return [
    'styles:',
    '  s:',
    '    # a comment the section must keep',
    '    fontSize: 9',
    ...body.map((line) => `    ${line}`),
    '    textAlign: center',
    'sections:',
    '  body:',
    '    type: flow',
    '    items: []',
    '',
  ].join('\n');
}

function doc(): string {
  return screen.getByTestId('doc').textContent ?? '';
}

function clear(label: string) {
  fireEvent.click(screen.getByRole('button', { name: `Clear ${label}` }));
}

/** The clear buttons on screen, by name. */
function clearButtons(): (string | null)[] {
  return screen
    .queryAllByRole('button', { name: /^Clear / })
    .map((button) => button.getAttribute('aria-label'));
}

describe('the clear button', () => {
  it('removes only the line of a style written as textDecoration: none, and undo restores it', () => {
    const src = source('textDecoration: none');
    const edits: FieldEdit[] = [];
    render(<LiveHost source={src} fields={fields('textDecoration')} edits={edits} />);
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(boxes.map((box) => box.checked)).toEqual([false, false]);
    clear('Underline & strikethrough');
    expect(edits).toEqual([{ keys: ['textDecoration'], value: undefined }]);
    expect(doc()).toBe(source());
    expect(clearButtons()).toEqual([]);
    fireEvent.click(screen.getByText('undo'));
    expect(doc()).toBe(src);
    expect(clearButtons()).toEqual(['Clear Underline & strikethrough']);
  });

  it('is on each set row, a value that cannot be changed there included, and on no unset one', () => {
    render(
      <LiveHost
        source={source('letterSpacing: 2', 'borderWidth: { top: 1 }', 'lineBreak: ~', 'opacity: 5')}
        fields={fields('letterSpacing', 'borderWidth', 'borderColor', 'lineBreak', 'opacity')}
      />,
    );
    expect(clearButtons()).toEqual(['Clear Border width', 'Clear Letter spacing', 'Clear Opacity']);
  });

  it('is not on a required key, with or without a control', () => {
    render(
      <LiveHost
        source={source('text: price', 'color: { a: b }')}
        fields={[
          field('text', { kind: 'text' }, true),
          field('color', { kind: 'map', entry: [] }, true),
        ]}
      />,
    );
    expect(screen.getByLabelText('Text')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Color' })).toBeTruthy();
    expect(clearButtons()).toEqual([]);
  });

  it('comes after the controls of its row, and outside the group they are in', () => {
    const { container } = render(
      <LiveHost
        source={source('letterSpacing: 2', 'textDecoration: underline')}
        fields={fields('letterSpacing', 'textDecoration')}
      />,
    );
    expect(
      Array.from(
        container.querySelectorAll('input, button'),
        (control) => control.getAttribute('aria-label') ?? control.getAttribute('type'),
      ),
    ).toEqual([
      'text',
      'Increase Letter spacing',
      'Decrease Letter spacing',
      'Clear Letter spacing',
      'checkbox',
      'checkbox',
      'Clear Underline & strikethrough',
      'button',
    ]);
    const lines = screen.getByRole('group', { name: 'Underline & strikethrough' });
    expect(within(lines).queryByRole('button')).toBeNull();
  });

  it('writes nothing in a draft until save', () => {
    const src = source('letterSpacing: 2');
    render(<DraftHost source={src} fields={fields('letterSpacing')} />);
    clear('Letter spacing');
    expect((screen.getByLabelText('Letter spacing') as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(screen.getByLabelText('Letter spacing'));
    expect(doc()).toBe(src);
    fireEvent.click(screen.getByText('save'));
    expect(doc()).toBe(source());
  });
});

describe('the focus after clearing', () => {
  const PICKERS: Pick<SchemaContext, 'unset' | 'refs'> = { unset: 'blank', refs: { dataKey: [] } };

  it('is on the first control of the same row', () => {
    const cases: readonly [CatalogField, string, string, () => HTMLElement][] = [
      [
        fields('letterSpacing')[0],
        'letterSpacing: 2',
        'Letter spacing',
        () => screen.getByLabelText('Letter spacing'),
      ],
      [
        fields('lineBreak')[0],
        'lineBreak: strict',
        'Line-break rules',
        () => screen.getByLabelText('Line-break rules'),
      ],
      [
        fields('textDecoration')[0],
        'textDecoration: line_through',
        'Underline & strikethrough',
        () => screen.getByRole('checkbox', { name: 'Underline' }),
      ],
      [
        fields('borderColor')[0],
        "borderColor: '#336699'",
        'Border color',
        () => screen.getByRole('button', { name: 'Border color' }),
      ],
      [
        field('text', { kind: 'ref', ref: 'dataKey' }),
        'text: price',
        'Text',
        () => screen.getByLabelText('Text'),
      ],
      // The value that could not be changed there gives way to the control.
      [
        fields('borderWidth')[0],
        'borderWidth: { top: 1 }',
        'Border width',
        () => screen.getByLabelText('Border width'),
      ],
    ];
    for (const [on, line, label, control] of cases) {
      const { unmount } = render(
        <LiveHost source={source(line)} fields={[on]} context={PICKERS} />,
      );
      clear(label);
      expect(doc()).toBe(source());
      expect(document.activeElement).toBe(control());
      unmount();
    }
  });

  it('is on the row cleared, not on the first one', () => {
    render(
      <LiveHost
        source={source('letterSpacing: 2', 'opacity: 0.5')}
        fields={fields('letterSpacing', 'opacity')}
      />,
    );
    clear('Opacity');
    expect(document.activeElement).toBe(screen.getByLabelText('Opacity'));
  });

  /** A key with no control: its row goes away with its value. */
  const MAP = field('bindings', { kind: 'map', entry: [] });

  it('is on the next row that has a control when the row itself goes away', () => {
    const between = field('color', { kind: 'map', entry: [] }, true);
    render(
      <LiveHost
        source={source('text: a', 'bindings: { a: b }', 'color: { a: b }')}
        fields={[field('text', { kind: 'text' }), MAP, between, ...fields('letterSpacing')]}
      />,
    );
    clear('Merge fields');
    expect(screen.queryByRole('group', { name: 'Merge fields' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText('Letter spacing'));
  });

  it('is nowhere when no row follows and the section has no heading', () => {
    render(<LiveHost source={source('bindings: { a: b }')} fields={[MAP]} />);
    clear('Merge fields');
    expect(doc()).toBe(source());
    expect(document.activeElement).toBe(document.body);
  });

  it('is on the heading of More settings when no row follows', () => {
    render(
      <LiveHost
        source={source('text: a', 'bindings: { a: b }')}
        fields={[field('text', { kind: 'text' }), MAP]}
        section={SchemaDisclosure}
      />,
    );
    const heading = screen.getByRole('button', { name: 'More settings (2 set)' });
    fireEvent.click(heading);
    clear('Merge fields');
    expect(document.activeElement).toBe(heading);
  });

  it('is on what the host names when More settings goes away with its last field', () => {
    render(
      <LiveHost
        source={source('text: a', 'bindings: { a: b }')}
        fields={[field('text', { kind: 'text' }), MAP]}
        section={(props) => (
          <>
            {'bindings' in props.values ? (
              <SchemaDisclosure
                {...props}
                fallbackFocus={() => screen.getByRole('button', { name: 'after' })}
              />
            ) : null}
            <button type="button">after</button>
          </>
        )}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'More settings (2 set)' }));
    clear('Merge fields');
    expect(screen.queryByLabelText('Text')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'after' }));
  });

  it('is on the control of a row whose label has a help button', () => {
    const help = (key: string) =>
      key === 'opacity' ? { title: 'About opacity', body: 'How much shows through.' } : undefined;
    render(
      <LiveHost
        source={source('letterSpacing: 2', 'opacity: 0.5')}
        fields={fields('letterSpacing', 'opacity')}
        context={{ unset: 'blank', help }}
      />,
    );
    const hints = screen.getAllByRole('button', { name: /^About / });
    expect(hints).toHaveLength(1);
    clear('Opacity');
    expect(document.activeElement).toBe(screen.getByLabelText('Opacity'));
    fireEvent.click(hints[0]);
    expect(screen.getByText('How much shows through.')).toBeTruthy();
  });
});
