// The examples of an item's unset fields: one row for each place that can make a
// value, and the same rows with two of them set.

import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { I18nProvider } from '../i18n/context';
import { UnsetValueGallery } from './UnsetValueGallery';

it('shows a value from each place, and a set field without a source', () => {
  render(
    <I18nProvider locale="en">
      <UnsetValueGallery />
    </I18nProvider>,
  );
  const [unset, set] = screen.getAllByRole('figure');
  const sources = (panel: HTMLElement) =>
    within(panel)
      .getAllByText(/^(From|Inherited)/)
      .map((line) => line.textContent);
  const size = (panel: HTMLElement) =>
    within(panel).getByLabelText('Font size') as HTMLInputElement;
  expect(
    [unset, set].map((panel) => [
      panel.querySelector('figcaption')?.textContent,
      panel.querySelectorAll('[data-field-row]').length,
    ]),
  ).toEqual([
    ['Nothing set (255px)', 9],
    ['Set on the item (255px)', 9],
  ]);
  // The one value the engine starts at.
  expect((within(unset).getByLabelText('Letter spacing') as HTMLInputElement).placeholder).toBe(
    '0',
  );
  const style = 'From style "Heading"';
  expect([size(unset).value, size(unset).placeholder]).toEqual(['', '12']);
  expect(size(set).value).toBe('9');
  expect(sources(unset).sort()).toEqual([
    'From document defaults',
    style,
    style,
    style,
    `${style} (blue)`,
    `${style} (each side has its own border)`,
    'Inherited from the level above',
    'Inherited from the level above',
  ]);
  // The size and the lines are set there.
  expect(sources(set)).toHaveLength(6);
  const boxes = (panel: HTMLElement) =>
    (within(panel).getAllByRole('checkbox') as HTMLInputElement[]).map((box) => box.checked);
  expect([boxes(unset), boxes(set)]).toEqual([
    [true, false],
    [false, false],
  ]);
  // An example stays as it was after an edit.
  fireEvent.click(within(unset).getByRole('checkbox', { name: 'Underline' }));
  expect(boxes(unset)).toEqual([true, false]);
});
