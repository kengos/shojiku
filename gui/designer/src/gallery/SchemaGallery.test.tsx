// The gallery page's component over one section per kind, on named keys of the
// real catalog so that a key the engine adds changes no example: each is headed
// by its kind and example key, each row by the state it draws, an
// unshowable value draws the read-only row, and an edit shows the last
// `FieldEdit` beside the row without writing the value back.

import { type CatalogField, type CatalogSurface, surfaceFields } from '@shojiku/designer-core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../i18n/context';
import { COMPOSITES } from '../panel/schema/composites';
import { type GallerySection, galleryCases, type Sample } from './gallerySections';
import { SchemaGallery } from './SchemaGallery';

/** The section of the field `key` of `surface`. */
function section(
  title: string,
  surface: GallerySection['source']['surface'],
  key: string,
  sample: Sample,
): GallerySection {
  const of: CatalogSurface =
    surface === 'style' ? { kind: 'style' } : { kind: 'item', type: surface.slice('item:'.length) };
  const field = surfaceFields(of, COMPOSITES).find((one) => one.key === key) as CatalogField;
  return { title, source: { surface, key }, field, cases: galleryCases(field, sample) };
}

const SECTIONS = [
  section('enum', 'style', 'fontStyle', { set: 'italic', unshowable: 42 }),
  section('number', 'style', 'lineHeight', { set: 1.5, unshowable: { value: 1.5 } }),
  section('map', 'item:text', 'bindings', { set: { name: { key: 'customer_name' } } }),
  section('opaque', 'item:text', 'link', { set: { href: 'https://example.com' } }),
];

function row(name: string, state: string): HTMLElement {
  const region = screen.getByRole('region', { name });
  return within(region).getByRole('group', { name: state });
}

function renderGallery() {
  return render(
    <I18nProvider locale="en">
      <SchemaGallery sections={SECTIONS} />
    </I18nProvider>,
  );
}

describe('SchemaGallery', () => {
  it('heads each section with its kind, example key and surface', () => {
    renderGallery();
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual([
      'enum — fontStyle (style)',
      'number — lineHeight (style)',
      'map — bindings (item:text)',
      'opaque — link (item:text)',
    ]);
  });

  it('labels the rows of a section with the states it draws', () => {
    renderGallery();
    const region = screen.getByRole('region', { name: 'number — lineHeight (style)' });
    expect(
      Array.from(region.querySelectorAll('fieldset'), (row) => row.getAttribute('aria-label')),
    ).toEqual(['unset', 'set', 'unshowable', 'out of range']);
  });

  it('names and steps a field as a key of the shape it is on', () => {
    render(
      <I18nProvider locale="en">
        <SchemaGallery
          sections={[
            section('number', 'style', 'lineHeight', { set: 1.5 }),
            section('string', 'item:page_number', 'format', { set: '{page}' }),
          ]}
        />
      </I18nProvider>,
    );
    const lines = row('number — lineHeight (style)', 'set');
    fireEvent.click(within(lines).getByRole('button', { name: /increase/i }));
    expect(lines.textContent).toContain('1.6');
    const pattern = row('string — format (item:page_number)', 'set');
    expect(within(pattern).getByRole('textbox', { name: 'Pattern' })).toBeTruthy();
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
        name: 'Upright (not set)',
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
        <SchemaGallery context={{ unset: 'blank' }} sections={SECTIONS} />
      </I18nProvider>,
    );
    expect(
      within(row('enum — fontStyle (style)', 'unset')).getByRole('option', { name: '(default)' }),
    ).toBeTruthy();
  });

  it('draws the sections of the catalog by default', () => {
    render(
      <I18nProvider locale="en">
        <SchemaGallery />
      </I18nProvider>,
    );
    const titles = screen
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent?.split(' — ')[0]);
    expect(titles).toEqual(expect.arrayContaining(['color', 'enum', 'composite: TextDecoration']));
    expect(new Set(titles).size).toBe(titles.length);
  });
});
