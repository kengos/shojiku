// The gallery page body draws its four parts in order.

import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { I18nProvider } from '../i18n/context';
import { GalleryPage } from './GalleryPage';

it('draws the keys without a word, the panel rows, the unset values, then the schema gallery', () => {
  render(
    <I18nProvider locale="en">
      <GalleryPage />
    </I18nProvider>,
  );
  const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
  expect(headings.slice(0, 4)).toEqual([
    'Keys without a word',
    'Panel rows',
    "Values of an item's unset fields",
    expect.stringMatching(/ — \w+ \(style\)$/),
  ]);
});
