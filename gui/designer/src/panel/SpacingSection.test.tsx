// The placement tab's spacing section, driven through PropertyPanel over a REAL
// editor so each assertion reads the file: the padding and margin editors (all
// sides, per side with units, `auto` only where the owner distributes space, a
// flow-body table's left/right only), the capability gates, and the round trip of a
// one-side edit.

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { releaseCatalog, restoreCatalog } from '../testkit/catalogRelease';
import { PropertyPanel } from './PropertyPanel';

afterEach(restoreCatalog);

const FLOW = 'sections.body.items[0]';

function flowDoc(item: string): string {
  return `sections:
  body:
    type: flow
    items:
      - ${item}
`;
}

function Harness({
  text,
  path = FLOW,
  capabilities,
}: {
  text: string;
  path?: string;
  capabilities?: readonly string[];
}) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path={path} capabilities={capabilities} gridStep={5} />
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

function layout(text: string, path?: string, capabilities?: readonly string[]) {
  render(<Harness text={text} path={path} capabilities={capabilities} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Layout' }));
}

const file = () => screen.getByTestId('doc').textContent ?? '';
const summary = () =>
  document.getElementById(
    screen.getByRole('button', { name: 'Spacing' }).getAttribute('aria-describedby') ?? '',
  )?.textContent;
const openSection = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const commit = (label: string, value: string) => {
  const field = screen.getByLabelText(label);
  fireEvent.change(field, { target: { value } });
  fireEvent.blur(field);
};

describe('the spacing section', () => {
  it('sets every side at once, then one side with a unit, in one form each', () => {
    layout(flowDoc('{ type: text, text: hi }'));
    openSection('Spacing');
    commit('Padding (all sides)', '6');
    expect(file()).toContain('padding: 6');
    commit('Padding: Top', '5mm');
    expect(file()).toContain('padding: { top: 5mm, right: 6, bottom: 6, left: 6 }');
    commit('Padding: Right', '');
    expect(file()).not.toContain('right: 6');
  });

  it('edits one side of an existing map and leaves the others byte-exact', () => {
    layout(flowDoc('{ type: text, text: hi, box: { padding: { top: 4mm, left: 10% } } }'));
    openSection('Spacing');
    commit('Padding: Bottom', '2');
    expect(file()).toContain('top: 4mm');
    expect(file()).toContain('left: 10%');
    expect(file()).toContain('bottom: 2');
  });

  it('steps a side and the all-sides value by a point, never below 0', () => {
    layout(flowDoc('{ type: text, text: hi }'));
    openSection('Spacing');
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Padding (all sides)' }));
    expect(file()).not.toContain('padding');
    fireEvent.click(screen.getByRole('button', { name: 'Increase Padding (all sides)' }));
    expect(file()).toContain('padding: 1');
    fireEvent.click(screen.getByRole('button', { name: 'Increase Padding: Left' }));
    expect(file()).toContain('left: 2');
  });

  it('lets a margin go negative and, in the flow body, auto on left and right only', () => {
    layout(flowDoc('{ type: text, text: hi }'));
    openSection('Spacing');
    commit('Margin: Top', '-4');
    expect(file()).toContain('margin: { top: -4 }');
    // Left and right are type-or-pick fields: `auto` is a row, not a keyword to know.
    fireEvent.click(screen.getByRole('button', { name: 'Choose a value for Margin: Left' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Auto/ }));
    expect(file()).toContain('left: auto');
    // A top side cannot take it here: typing it authors nothing.
    commit('Margin: Bottom', 'auto');
    expect(file()).not.toContain('bottom: auto');
  });

  it('shows an authored auto the placement cannot use, and says it counts as 0', () => {
    layout(
      `sections:
  header:
    items:
      - { type: text, text: hi, box: { x: 0, y: 0, margin: { top: auto } } }
  body:
    type: flow
    items: []
`,
      'sections.header.items[0]',
    );
    openSection('Spacing');
    expect((screen.getByLabelText('Margin: Top') as HTMLInputElement).value).toBe('auto');
    expect(screen.getByText(/has no effect here, so Margin: Top counts as 0/)).not.toBeNull();
  });

  it('says of a side of spaces alone that it cannot be shown', () => {
    layout(
      flowDoc('{ type: table, data: { key: rows }, columns: [], box: { padding: { top: " " } } }'),
    );
    openSection('Spacing');
    expect(screen.getByRole('group', { name: 'Padding: Top' }).textContent).toMatch(
      /can't be shown or changed here/,
    );
  });

  it('shows the sides that do nothing on a flow-body table while they are set, with ×', () => {
    const table = (box: string) =>
      flowDoc(`{ type: table, data: { key: rows }, columns: []${box} }`);
    layout(
      table(
        ', box: { padding: { left: 1, bottom: 2mm }, margin: { top: auto, bottom: [1], right: 5 } }',
      ),
    );
    openSection('Spacing');
    expect(screen.queryByRole('textbox', { name: 'Margin: Top' })).toBeNull();
    const said = (name: string) => screen.getByRole('group', { name }).textContent;
    expect(said('Padding: Bottom')).toBe('2mm');
    expect(said('Margin: Top')).toBe('auto');
    expect(said('Margin: Bottom')).toMatch(/can't be shown or changed here/);
    expect(screen.getAllByText('This setting has no effect here.')).toHaveLength(3);
    // The line for an `auto` that counts as 0 is of the sides with a field.
    expect(screen.queryByText(/counts as 0/)).toBeNull();
    const clear = (name: string) =>
      fireEvent.click(screen.getByRole('button', { name: `Clear ${name}` }));
    clear('Padding: Bottom');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Clear Margin: Top' }));
    clear('Margin: Top');
    clear('Margin: Bottom');
    expect(file()).toBe(table(', box: { padding: { left: 1 }, margin: { right: 5 } }'));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Spacing' }));
  });

  it('takes the last side of a flow-body table off with its map', () => {
    layout(
      flowDoc('{ type: table, data: { key: rows }, columns: [], box: { margin: { top: 5 } } }'),
    );
    openSection('Spacing');
    fireEvent.click(screen.getByRole('button', { name: 'Clear Margin: Top' }));
    expect(file()).toBe(flowDoc('{ type: table, data: { key: rows }, columns: [] }'));
  });

  it('has no row for a side that one number sets on a flow-body table', () => {
    layout(flowDoc('{ type: table, data: { key: rows }, columns: [], box: { margin: 5 } }'));
    openSection('Spacing');
    expect(screen.queryByText('This setting has no effect here.')).toBeNull();
    expect((screen.getByLabelText('Margin: Left') as HTMLInputElement).value).toBe('5');
  });

  it.each([
    ['5', '{ right: 20, left: 5 }'],
    ['', '{ right: 20 }'],
  ])('writes no side that does nothing on a flow-body table for "%s" on one', (typed, sides) => {
    const table = (edge: string) =>
      flowDoc(
        `{ type: table, data: { key: rows }, columns: [], box: { padding: ${edge}, margin: ${edge} } }`,
      );
    layout(table('20'));
    openSection('Spacing');
    commit('Padding: Left', typed);
    commit('Margin: Left', typed);
    expect(file()).toBe(table(sides));
    expect(screen.queryByText('This setting has no effect here.')).toBeNull();
  });

  it('offers auto only where the engine has it', () => {
    const text = flowDoc('{ type: text, text: hi, box: { margin: { left: 1 } } }');
    layout(text, undefined, ['box.margin']);
    openSection('Spacing');
    expect(screen.queryByRole('button', { name: 'Choose a value for Margin: Left' })).toBeNull();
    commit('Margin: Left', 'auto');
    expect(file()).toBe(text);
    cleanup();
    layout(text, undefined, ['box.margin', 'margin.auto']);
    openSection('Spacing');
    commit('Margin: Left', 'auto');
    expect(file()).toContain('left: auto');
  });

  it('refuses a value outside the range of the key, on one side and on all', () => {
    const text = flowDoc('{ type: text, text: hi }');
    layout(text);
    openSection('Spacing');
    for (const [label, bad] of [
      ['Padding (all sides)', ['1000001', '-1']],
      ['Padding: Top', ['1000001', '40000cm', '-1mm']],
      ['Margin (all sides)', ['1000001', '-1000001']],
      ['Margin: Top', ['1000001', '-1000001']],
    ] as const) {
      for (const typed of bad) {
        commit(label, typed);
        expect(file(), `${label} ${typed}`).toBe(text);
      }
    }
    commit('Padding: Top', '1000000');
    commit('Margin (all sides)', '-1000000');
    expect(file()).toContain('padding: { top: 1000000 }');
    expect(file()).toContain('margin: -1000000');
    for (const label of ['Increase Padding: Top', 'Decrease Margin (all sides)']) {
      const before = file();
      fireEvent.click(screen.getByRole('button', { name: label }));
      expect(file()).toBe(before);
    }
  });

  it('follows the engine to another range and other units', () => {
    releaseCatalog(['Length'], 'x-shojiku-units', ['pt', 'mm']);
    releaseCatalog(['EdgeSpec'], 'minimum', -10);
    releaseCatalog(['EdgeMapRepr', 'properties', 'top'], 'maximum', 20);
    layout(flowDoc('{ type: text, text: hi }'));
    openSection('Spacing');
    commit('Margin (all sides)', '-11');
    commit('Margin: Top', '21');
    commit('Margin: Top', '5%');
    expect(file()).toBe(flowDoc('{ type: text, text: hi }'));
    commit('Margin (all sides)', '-9.5');
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Margin (all sides)' }));
    expect(file()).toContain('margin: -10 ');
    commit('Margin: Top', '20');
    expect(file()).toContain('top: 20');
  });

  it('steps a side authored in mm in mm, and explains a percent side cannot step', () => {
    layout(flowDoc('{ type: text, text: hi, box: { padding: { top: 4mm, left: 10% } } }'));
    openSection('Spacing');
    fireEvent.click(screen.getByRole('button', { name: 'Increase Padding: Top' }));
    expect(file()).toMatch(/top: 4\.\d+mm/);
    expect(
      screen.getByRole('button', { name: 'Increase Padding: Left' }).hasAttribute('disabled'),
    ).toBe(true);
    expect(screen.getAllByText(/cannot be stepped/).length).toBeGreaterThan(0);
  });

  it('offers a rect its margin but no padding (nothing to inset)', () => {
    layout(flowDoc('{ type: rect, box: { w: 10, h: 10 } }'));
    openSection('Spacing');
    expect(screen.queryByLabelText('Padding (all sides)')).toBeNull();
    expect(screen.getByLabelText('Margin (all sides)')).not.toBeNull();
  });

  it('narrows a flow-body table to its left and right sides, auto centring it', () => {
    layout(flowDoc('{ type: table, data: { key: rows }, columns: [] }'));
    openSection('Spacing');
    expect(screen.queryByLabelText('Padding (all sides)')).toBeNull();
    expect(screen.queryByLabelText('Padding: Top')).toBeNull();
    expect(screen.getByLabelText('Padding: Left')).not.toBeNull();
    expect(screen.getByLabelText('Margin: Right')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'About Spacing' }));
    expect(screen.getByText(/centres it/)).not.toBeNull();
  });

  it('summarises the spacing while closed', () => {
    layout(flowDoc('{ type: text, text: hi, box: { padding: 6, margin: { top: 2 } } }'));
    expect(screen.getByText('Padding 6pt · Margin per side')).not.toBeNull();
  });

  it('says that there is none while neither is set', () => {
    layout(flowDoc('{ type: text, text: hi }'));
    expect(summary()).toBe('None');
  });

  it('names a padding and a margin it cannot show without claiming a value', () => {
    layout(flowDoc('{ type: text, text: hi, box: { padding: 4mm, margin: 4mm } }'));
    expect(summary()).toBe('Padding · Margin');
  });

  it.each([
    ['a padding that has a field', '{ type: text, text: hi, box: { padding: ~ } }', undefined],
    ['a padding that does nothing', '{ type: rect, box: { w: 9, padding: ~ } }', undefined],
    ['a margin the engine lacks', '{ type: text, box: { margin: ~ } }', ['box.padding']],
  ])('counts %s and is null as none', (_, item, capabilities) => {
    layout(flowDoc(item), undefined, capabilities);
    expect(summary()).toBe('None');
    openSection('Spacing');
    expect(screen.queryByText('This setting has no effect here.')).toBeNull();
  });

  it('explains both on an item that takes every side', () => {
    layout(flowDoc('{ type: text, text: hi }'));
    fireEvent.click(screen.getByRole('button', { name: 'About Spacing' }));
    expect(screen.getByText(/^Padding is the space between the border/)).not.toBeNull();
  });

  it('has a field for only the one the engine has', () => {
    const text = flowDoc('{ type: text, text: hi, box: { padding: 6, margin: 2 } }');
    layout(text, undefined, ['box.margin']);
    expect(summary()).toBe('Padding 6pt · Margin 2pt');
    openSection('Spacing');
    expect(screen.queryByLabelText('Padding (all sides)')).toBeNull();
    expect(screen.getByLabelText('Margin (all sides)')).not.toBeNull();
    cleanup();
    layout(text, undefined, ['box.padding']);
    openSection('Spacing');
    expect(screen.getByLabelText('Padding (all sides)')).not.toBeNull();
    expect(screen.queryByLabelText('Margin (all sides)')).toBeNull();
  });

  it('withholds padding and margin without their capabilities', () => {
    layout(flowDoc('{ type: text, text: hi }'), undefined, ['box.minmax']);
    expect(screen.queryByRole('button', { name: 'Spacing' })).toBeNull();
    openSection('Size limits');
    expect(screen.getByLabelText('Min width')).not.toBeNull();
  });
});
