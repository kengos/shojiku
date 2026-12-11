// The gallery page's component over the real catalog: each section is headed
// by its kind and example key, each row by the state it draws, an
// unshowable value draws the read-only row, and an edit shows the last
// `FieldEdit` beside the row without writing the value back.

import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../i18n/context';
import { SchemaGallery } from './SchemaGallery';

function row(section: string, state: string): HTMLElement {
  const region = screen.getByRole('region', { name: section });
  return within(region).getByRole('group', { name: state });
}

function renderGallery() {
  return render(
    <I18nProvider locale="en">
      <SchemaGallery />
    </I18nProvider>,
  );
}

describe('SchemaGallery', () => {
  it('heads each section with its kind, example key and surface', () => {
    renderGallery();
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual([
      'color — backgroundColor (style)',
      'sides — borderColor (style)',
      'length — fontSize (style)',
      'text — fontFamily (style)',
      'enum — fontStyle (style)',
      'number — lineHeight (style)',
      'percent — opacity (style)',
      'composite: TextCombineUpright — textCombineUpright (style)',
      'composite: TextDecoration — textDecoration (style)',
      'map — bindings (item:text)',
      'opaque — link (item:text)',
      'boolean — autoPageBreak (item:table)',
      'ref — anchor (item:ellipse)',
    ]);
  });

  it('labels the rows of a section with the states it draws', () => {
    renderGallery();
    const region = screen.getByRole('region', { name: 'number — lineHeight (style)' });
    expect(
      within(region)
        .getAllByRole('group')
        .map((g) => g.getAttribute('aria-label')),
    ).toEqual(['unset', 'set', 'unshowable', 'out of range']);
  });

  it('draws the field in a set row and the read-only row for an unshowable value', () => {
    renderGallery();
    expect(
      (within(row('enum — fontStyle (style)', 'set')).getByRole('combobox') as HTMLSelectElement)
        .value,
    ).toBe('italic');
    const unshowable = row('enum — fontStyle (style)', 'unshowable');
    expect(within(unshowable).queryByRole('combobox')).toBeNull();
    expect(within(unshowable).getByText('Style')).toBeTruthy();
    expect(within(unshowable).getByText(/can't be shown or changed here/)).toBeTruthy();
  });

  it('names the initial value on an unset row by default', () => {
    renderGallery();
    expect(
      within(row('enum — fontStyle (style)', 'unset')).getByRole('option', {
        name: 'Not set (Upright)',
      }),
    ).toBeTruthy();
  });

  it('draws the nothing-to-draw text on an unset map row, and the read-only row on a set map row', () => {
    renderGallery();
    expect(
      within(row('map — bindings (item:text)', 'unset')).getByText('nothing to draw'),
    ).toBeTruthy();
    expect(
      within(row('map — bindings (item:text)', 'set')).getByText(/can't be shown or changed here/),
    ).toBeTruthy();
    expect(
      within(row('opaque — link (item:text)', 'unset')).getByText('nothing to draw'),
    ).toBeTruthy();
  });

  it('shows the last edit beside the row and leaves the example value as it was', () => {
    renderGallery();
    const set = row('enum — fontStyle (style)', 'set');
    expect(within(set).queryByText(/last edit/)).toBeNull();
    const select = within(set).getByRole('combobox') as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'normal' } });
    expect(
      within(set).getByText('last edit: {"keys":["fontStyle"],"value":"normal"}'),
    ).toBeTruthy();
    expect(select.value).toBe('italic');
    expect(within(row('enum — fontStyle (style)', 'unset')).queryByText(/last edit/)).toBeNull();
  });

  it('shows a removal as an edit without a value', () => {
    renderGallery();
    const set = row('enum — fontStyle (style)', 'set');
    fireEvent.change(within(set).getByRole('combobox'), { target: { value: '' } });
    expect(within(set).getByText('last edit: {"keys":["fontStyle"]}')).toBeTruthy();
  });

  it('uses the `unset` display of the `context` prop', () => {
    render(
      <I18nProvider locale="en">
        <SchemaGallery context={{ unset: 'blank' }} />
      </I18nProvider>,
    );
    expect(
      within(row('enum — fontStyle (style)', 'unset')).getByRole('option', { name: '(default)' }),
    ).toBeTruthy();
  });
});
