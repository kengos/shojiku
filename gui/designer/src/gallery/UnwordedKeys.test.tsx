// The list of what the catalog-driven fields draw with a key's own name or
// spelling, because the Designer has no word for it yet.

import { type CatalogField, surfaceFields } from '@shojiku/designer-core';
import { render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { COMPOSITES } from '../panel/schema/composites';
import { addCatalogKey, restoreCatalog } from '../testkit/catalogRelease';
import { UnwordedKeys } from './UnwordedKeys';

afterEach(restoreCatalog);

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
      drawn={[
        {
          shape: 'Style',
          fields: [
            ...LINE_BREAK,
            made('textGlow', { kind: 'enum', values: ['soft'] }),
            made('lineBreak', { kind: 'enum', values: ['strict', 'extra'] }),
          ],
        },
        {
          shape: 'Item.qr_code',
          fields: [made('errorCorrection', { kind: 'enum', values: ['low', 'top'] })],
        },
        {
          shape: 'LineStyle',
          fields: [made('style', { kind: 'enum', values: ['dashed', 'wavy'] })],
        },
      ]}
    />,
  );
  expect(
    region()
      .getAllByRole('listitem')
      .map((item) => item.textContent),
  ).toEqual([
    'Style.textGlow',
    'Style.textGlow: soft',
    'Style.lineBreak: extra',
    'Item.qr_code.errorCorrection: top',
    'LineStyle.style: wavy',
  ]);
});

it('asks about the keys of a style and of a line and the rows of an item, and not about a key with an editor', () => {
  render(<UnwordedKeys wordsOf={() => () => false} />);
  const names = region()
    .getAllByRole('listitem')
    .map((item) => item.textContent);
  expect(names).toEqual(
    expect.arrayContaining([
      'Style.fontSize',
      'Style.lineBreak: strict',
      'LineStyle.width',
      'Item.list.overflowText',
      'Item.qr_code.errorCorrection: low',
    ]),
  );
  expect(names).not.toContain('Item.text.text');
  expect(names).not.toContain('Item.image.bindings');
});

it('asks about a key the engine adds to a box, to a part of a table, to a band, to the body and to the page', () => {
  for (const place of [
    ['OptBox'],
    ['RowSpec'],
    ['TableHeaderSpec'],
    ['Band'],
    ['Body', 'oneOf', 'flow'],
    ['Body', 'oneOf', 'absolute'],
    ['PageSpec'],
  ]) {
    addCatalogKey(place, 'shade', { type: 'boolean' });
  }
  render(<UnwordedKeys />);
  expect(
    region()
      .getAllByRole('listitem')
      .map((item) => item.textContent),
  ).toEqual([
    'OptBox.shade',
    'RowSpec.shade',
    'TableHeaderSpec.shade',
    'Band.shade',
    'Body.flow.shade',
    'Body.absolute.shade',
    'PageSpec.shade',
  ]);
});

it('says so where every key has a word', () => {
  render(<UnwordedKeys drawn={[{ shape: 'Style', fields: LINE_BREAK }]} />);
  expect(region().queryAllByRole('listitem')).toEqual([]);
  expect(region().getByText('Every key and choice has a word.')).toBeTruthy();
});
