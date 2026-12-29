// The gallery page body draws its three parts in order.

import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { I18nProvider } from '../i18n/context';
import { GalleryPage } from './GalleryPage';

it('draws the panel rows, the unset values, then the schema gallery', () => {
  render(
    <I18nProvider locale="en">
      <GalleryPage />
    </I18nProvider>,
  );
  const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
  expect(headings.slice(0, 3)).toEqual([
    'Panel rows',
    "Values of an item's unset fields",
    'color — backgroundColor (style)',
  ]);
});
