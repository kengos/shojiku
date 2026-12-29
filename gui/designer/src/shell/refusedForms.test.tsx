// What a form of the Designer does when the document refuses its edit: it stays
// open with what was typed, the focus stays where it was, and a reason is said
// where a screen reader hears it. Driven from the composed Designer: the form
// that adds a data item, the forms and rename rows of the display formats and
// the named styles in the document settings.
import type { Op } from '@shojiku/designer-core';
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MAX_DEFS_EDITS } from '../data/defsPlan';
import { draw, makeTransport, pickMenu } from '../testkit/harness';

const ALIASED = 'Nothing was changed: this shares a value with another part through a YAML alias.';
const FULL = /limit is reached/;
const BODY = 'sections:\n  body:\n    type: flow\n    items:\n      - { type: text, text: a }\n';

describe('the form that adds a data field', () => {
  // Every item is in the map `properties:` takes through an alias.
  const SHARED_PROPERTIES = '$defs: &p { total: { type: number } }\ntype: object\nproperties: *p\n';

  function openAddForm(definitions: string) {
    const onDefinitionsChange = vi.fn();
    draw(makeTransport(), { source: BODY, definitions, onDefinitionsChange });
    pickMenu('File', 'Edit data fields…');
    fireEvent.click(screen.getByRole('button', { name: 'Add data field' }));
    const form = screen.getByRole('form', { name: 'Add data field' });
    return { form, onDefinitionsChange };
  }

  it('stays open with what was typed when an alias refuses the item, and the bar says why', () => {
    const { form, onDefinitionsChange } = openAddForm(SHARED_PROPERTIES);
    fireEvent.change(within(form).getByLabelText('Display label'), {
      target: { value: 'Grand total' },
    });
    const name = within(form).getByLabelText('Data name') as HTMLInputElement;
    fireEvent.change(name, { target: { value: 'grand' } });
    const add = within(form).getByRole('button', { name: 'Add' });
    add.focus();
    expect(screen.queryByText(ALIASED)).toBeNull();
    fireEvent.click(add);

    // The reason is a live region outside the form, above the view.
    const said = screen.getByText(ALIASED);
    expect(said.tagName).toBe('OUTPUT');
    expect(form.contains(said)).toBe(false);
    // Not the other refusal of this edit: the edit list is not full.
    expect(screen.queryByText(FULL)).toBeNull();
    expect(screen.getByRole('form', { name: 'Add data field' })).toBe(form);
    expect(name.value).toBe('grand');
    expect((within(form).getByLabelText('Display label') as HTMLInputElement).value).toBe(
      'Grand total',
    );
    expect(document.activeElement).toBe(add);
    expect(onDefinitionsChange).not.toHaveBeenCalled();
  });

  it('closes and selects the new item when the edit lands', () => {
    const { onDefinitionsChange } = openAddForm(
      'type: object\nproperties:\n  total: { type: number }\n',
    );
    const form = screen.getByRole('form', { name: 'Add data field' });
    fireEvent.change(within(form).getByLabelText('Data name'), { target: { value: 'grand' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Add' }));
    expect(screen.queryByRole('form', { name: 'Add data field' })).toBeNull();
    expect(onDefinitionsChange).toHaveBeenLastCalledWith(
      expect.stringContaining('grand'),
      expect.anything(),
    );
    expect(screen.queryByText(ALIASED)).toBeNull();
    expect(screen.getByRole('heading', { name: 'grand' })).toBeTruthy();
  });

  it('takes back what it said about a name once the edit list is what refuses', () => {
    const edits = Array.from(
      { length: MAX_DEFS_EDITS },
      (_, i): Op => ({ op: 'setScalar', keys: ['properties', `f${i}`, 'title'], value: 'x' }),
    );
    draw(makeTransport(), {
      source: BODY,
      definitions: 'type: object\nproperties:\n  total: { type: number }\n',
      initialDefinitionsEdits: edits,
    });
    pickMenu('File', 'Edit data fields…');
    fireEvent.click(screen.getByRole('button', { name: 'Add data field' }));
    const form = screen.getByRole('form', { name: 'Add data field' });
    const name = within(form).getByLabelText('Data name') as HTMLInputElement;
    fireEvent.change(name, { target: { value: 'total' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Add' }));
    expect(within(form).getByRole('status').textContent).toBe(
      'This place already has that data name. Choose a different name.',
    );
    fireEvent.change(name, { target: { value: 'grand' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Add' }));
    expect(within(form).queryByRole('status')).toBeNull();
    expect(screen.getByText(FULL)).toBeTruthy();
    expect(name.value).toBe('grand');
  });
});

// Each registry takes its map through an alias, so every edit under it is one
// the document refuses.
const REGISTRIES = [
  'x-formats: &formats',
  '  stamp: { type: date, pattern: "yyyy" }',
  'x-styles: &styles',
  '  head: { fontSize: 12 }',
  'formats: *formats',
  'styles: *styles',
  BODY,
].join('\n');

function openSettings(section: RegExp) {
  const onChange = vi.fn();
  draw(makeTransport(), { source: REGISTRIES, onChange });
  pickMenu('File', 'Document settings');
  fireEvent.click(screen.getByRole('button', { name: section }));
  return onChange;
}

/** The button of a registry row that opens its form (not its menu). */
function face(name: string): HTMLElement {
  const found = screen.getAllByRole('button').find((button) => {
    const text = button.textContent ?? '';
    return text.startsWith(name) && button.getAttribute('aria-haspopup') === null;
  });
  if (found === undefined) {
    throw new Error(`no row for ${name}`);
  }
  return found;
}

/** Press Save in the open dialog, then check that it is still there, that the
 * focus did not move, and that it says `ALIASED` in a live region of its own. */
function saveRefused(onChange: ReturnType<typeof vi.fn>): HTMLElement {
  const dialog = screen.getByRole('dialog');
  const save = within(dialog).getByRole('button', { name: 'Save' });
  save.focus();
  expect(within(dialog).queryByRole('status')).toBeNull();
  onChange.mockClear();
  fireEvent.click(save);
  expect(screen.getByRole('dialog')).toBe(dialog);
  expect(within(dialog).getByRole('status').textContent).toBe(ALIASED);
  expect(document.activeElement).toBe(save);
  expect(onChange).not.toHaveBeenCalled();
  return dialog;
}

describe('the form of a display format', () => {
  it('stays open with the new format when an alias refuses it, and says why in the dialog', () => {
    const onChange = openSettings(/Display formats/);
    fireEvent.click(screen.getByRole('button', { name: 'New format' }));
    fireEvent.change(screen.getByLabelText('Format name'), { target: { value: 'closing' } });
    fireEvent.change(screen.getByLabelText('Pattern'), { target: { value: 'yyyy.MM.dd' } });
    const dialog = saveRefused(onChange);
    expect((within(dialog).getByLabelText('Format name') as HTMLInputElement).value).toBe(
      'closing',
    );
    expect((within(dialog).getByLabelText('Pattern') as HTMLInputElement).value).toBe('yyyy.MM.dd');
  });

  it('stays open with the edited pattern when an alias refuses it', () => {
    const onChange = openSettings(/Display formats/);
    fireEvent.click(face('stamp'));
    fireEvent.change(screen.getByLabelText('Pattern'), { target: { value: 'yyyy/MM' } });
    const dialog = saveRefused(onChange);
    expect((within(dialog).getByLabelText('Pattern') as HTMLInputElement).value).toBe('yyyy/MM');
  });
});

describe('the form of a named style', () => {
  it('stays open with the new style when an alias refuses it, and says why in the dialog', () => {
    const onChange = openSettings(/^Styles/);
    fireEvent.click(screen.getByRole('button', { name: 'New style' }));
    fireEvent.change(screen.getByLabelText('Style name'), { target: { value: 'note' } });
    const dialog = saveRefused(onChange);
    expect((within(dialog).getByLabelText('Style name') as HTMLInputElement).value).toBe('note');
  });

  it('stays open with the edited field when an alias refuses it', () => {
    const onChange = openSettings(/^Styles/);
    fireEvent.click(face('head'));
    const dialog = screen.getByRole('dialog');
    const size = within(dialog).getByLabelText('Font size') as HTMLInputElement;
    fireEvent.change(size, { target: { value: '14' } });
    fireEvent.blur(size);
    saveRefused(onChange);
    expect((within(dialog).getByLabelText('Font size') as HTMLInputElement).value).toBe('14');
  });
});

describe('the row that renames an entry of a registry', () => {
  it.each([
    [/Display formats/, 'stamp', 'Format name', 'cutoff'],
    [/^Styles/, 'head', 'Style name', 'title'],
  ])(
    'stays open with the new name when an alias refuses it: %s',
    async (section, entry, label, typed) => {
      const onChange = openSettings(section);
      fireEvent.click(screen.getByRole('button', { name: `${entry} actions` }));
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }));
      const input = screen.getByLabelText(label) as HTMLInputElement;
      fireEvent.change(input, { target: { value: typed } });
      onChange.mockClear();
      fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
      // Said once, in the bar above the settings: nothing covers it here.
      expect(screen.getByText(ALIASED).tagName).toBe('OUTPUT');
      expect(screen.getByLabelText(label)).toBe(input);
      expect(input.value).toBe(typed);
      expect(onChange).not.toHaveBeenCalled();
    },
  );
});
