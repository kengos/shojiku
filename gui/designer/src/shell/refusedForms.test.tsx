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
  const SHARED_PROPERTIES =
    '$defs: &p { total: { type: number } }\ntype: object\nproperties: *p\n';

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
