// The keys and choices of the catalog-driven fields that the Designer has no
// English word for yet, so whoever writes the words can see which are left.

import {
  type CatalogField,
  type CatalogSurface,
  itemTypes,
  surfaceFields,
  surfaceShape,
} from '@shojiku/designer-core';
import { DEFAULT_CATALOG } from '../i18n/catalog';
import { COMPOSITES } from '../panel/schema/composites';
import { ownEditorKeys } from '../panel/schema/keyPlaces';
import { hasWordIn, unwordedKeys } from '../panel/schema/unworded';

/** The surfaces whose fields the panel draws from the catalog. The keys of
 * `defaults.style` are all keys of a named style. */
const SURFACES: readonly CatalogSurface[] = [
  { kind: 'style' },
  { kind: 'lineStyle' },
  ...itemTypes().map((type) => ({ kind: 'item', type }) as const),
  { kind: 'shape', shape: 'OptBox' },
  { kind: 'shape', shape: 'RowSpec' },
  { kind: 'shape', shape: 'TableHeaderSpec' },
  { kind: 'shape', shape: 'Band' },
  { kind: 'shape', shape: 'Body.flow' },
  { kind: 'shape', shape: 'Body.absolute' },
  { kind: 'shape', shape: 'PageSpec' },
];

/** The fields drawn for one shape. */
export interface DrawnFields {
  readonly shape: string;
  readonly fields: readonly CatalogField[];
}

/** The fields of `surface` that no editor of the panel's own edits. */
function drawnFields(surface: CatalogSurface): DrawnFields {
  const shape = surfaceShape(surface);
  const own = ownEditorKeys(shape);
  return {
    shape,
    fields: surfaceFields(surface, COMPOSITES).filter(({ key }) => !own.includes(key)),
  };
}

const englishWords = (shape: string) => hasWordIn(DEFAULT_CATALOG.en.chrome, shape);

export function UnwordedKeys({
  drawn = SURFACES.map(drawnFields),
  wordsOf = englishWords,
}: {
  readonly drawn?: readonly DrawnFields[];
  readonly wordsOf?: (shape: string) => (key: string, value: string | null) => boolean;
}) {
  const unworded = drawn.flatMap(({ shape, fields }) =>
    unwordedKeys(fields, wordsOf(shape)).map(({ key, value }) =>
      value === null ? `${shape}.${key}` : `${shape}.${key}: ${value}`,
    ),
  );
  return (
    <section aria-labelledby="unworded-keys" className="p-4 pb-0">
      <h2 id="unworded-keys" className="m-0 mb-2 text-base font-semibold text-text">
        Keys without a word
      </h2>
      {unworded.length === 0 ? (
        <p className="m-0 text-sm text-muted">Every key and choice has a word.</p>
      ) : (
        <ul className="m-0 list-none p-0 text-sm text-text">
          {unworded.map((name) => (
            <li key={name}>
              <code>{name}</code>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
