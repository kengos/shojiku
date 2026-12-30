// What the unset row of a style's select says where no value can be shown.

import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { I18nProvider } from '../i18n/context';
import type { Cascade } from '../toolbar/effective';
import { StyleSelect } from './StyleSelect';

const unsetRow = (cascadeOrigin: Cascade['cascadeOrigin']) => {
  render(
    <I18nProvider locale="en">
      <StyleSelect
        styleKey="fontWeight"
        effective={{
          value: '',
          own: '',
          cascade: '',
          origin: cascadeOrigin,
          cascadeOrigin,
          styleName: '',
          cascadeStyleName: '',
        }}
        initial="normal"
        options={['normal', 'bold']}
        onCommit={() => {}}
        onSource={undefined}
      />
    </I18nProvider>,
  );
  return screen.getByRole<HTMLSelectElement>('combobox', { name: 'Weight' }).options[0].textContent;
};

it('names the value the engine starts at where the document has none', () => {
  expect(unsetRow('unset')).toBe('Regular (not set)');
});

it('names no value where a place it does not know may give one', () => {
  expect(unsetRow('unknown')).toBe('Not set');
});
