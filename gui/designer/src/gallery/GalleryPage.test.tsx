// The gallery page body draws its two parts in order.

import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { I18nProvider } from '../i18n/context';
import { GalleryPage } from './GalleryPage';

it('draws the panel rows before the schema gallery', () => {
  render(
    <I18nProvider locale="en">
      <GalleryPage />
    </I18nProvider>,
  );
  const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
  expect(headings.slice(0, 2)).toEqual(['Panel rows', 'color — backgroundColor (style)']);
});
