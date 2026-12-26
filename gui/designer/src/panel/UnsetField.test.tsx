// The space under a field: a line one can see takes its place, and a note only a
// screen reader reads leaves it as it is.

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../i18n/context';
import { UnsetField } from './UnsetField';

function spacing(source: { readonly kind: 'container' } | null) {
  render(
    <I18nProvider locale="en">
      <UnsetField own="" placeholder="10" source={source} onSource={undefined}>
        {(describedBy) => <input aria-describedby={describedBy} />}
      </UnsetField>
    </I18nProvider>,
  );
  const input = screen.getByRole('textbox');
  const note = document.getElementById(input.getAttribute('aria-describedby') ?? '');
  return [input.parentElement?.className, note?.className];
}

describe('UnsetField', () => {
  it('moves the space from the field to a line under it', () => {
    expect(spacing({ kind: 'container' })).toEqual(['[&>*]:mb-0 [&_fieldset]:mb-0', 'mb-2']);
  });

  it('adds no space for a note that is only read out', () => {
    expect(spacing(null)).toEqual(['', '']);
  });
});
