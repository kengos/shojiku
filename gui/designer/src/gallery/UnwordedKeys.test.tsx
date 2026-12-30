// The list of what the catalog-driven fields draw with a key's own name or
// spelling, because the Designer has no word for it yet.

import { type CatalogField, surfaceFields } from '@shojiku/designer-core';
import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { COMPOSITES } from '../panel/schema/composites';
import { UnwordedKeys } from './UnwordedKeys';

const LINE_BREAK = surfaceFields({ kind: 'style' }, COMPOSITES).filter(
  ({ key }) => key === 'lineBreak',
);

function made(key: string, spec: CatalogField['spec']): CatalogField {
  return {
    key,
    spec,
    needs: [],
    condition: undefined,
    inert: [],
    below: [],
    required: false,
    initial: undefined,
  };
}

const region = () => within(screen.getByRole('region', { name: 'Keys without a word' }));

it('lists the keys and the choices the English text has no word for', () => {
  render(
    <UnwordedKeys
      fields={[
        ...LINE_BREAK,
        made('textGlow', { kind: 'enum', values: ['soft'] }),
        made('lineBreak', { kind: 'enum', values: ['strict', 'extra'] }),
      ]}
    />,
  );
  expect(
    region()
      .getAllByRole('listitem')
      .map((item) => item.textContent),
  ).toEqual(['textGlow', 'textGlow: soft', 'lineBreak: extra']);
});

it('asks about the keys of a style and of a list, and about those of a list declaration', () => {
  render(<UnwordedKeys hasWord={() => false} />);
  expect(
    region()
      .getAllByRole('listitem')
      .map((item) => item.textContent),
  ).toEqual(expect.arrayContaining(['fontSize', 'lineBreak: strict', 'overflowText', 'scope']));
});

it('says so where every key has a word', () => {
  render(<UnwordedKeys fields={LINE_BREAK} />);
  expect(region().queryAllByRole('listitem')).toEqual([]);
  expect(region().getByText('Every key and choice has a word.')).toBeTruthy();
});
