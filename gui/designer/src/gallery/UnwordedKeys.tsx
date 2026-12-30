// The keys and choices of the catalog-driven fields that the Designer has no
// English word for yet, so whoever writes the words can see which are left.

import { type CatalogField, type CatalogSurface, surfaceFields } from '@shojiku/designer-core';
import { DEFAULT_CATALOG } from '../i18n/catalog';
import { COMPOSITES } from '../panel/schema/composites';
import { hasWordIn, unwordedKeys } from '../panel/schema/unworded';

/** The surfaces whose fields the panel draws from the catalog. The keys of
 * `defaults.style` are all keys of a named style. */
const SURFACES: readonly CatalogSurface[] = [{ kind: 'style' }, { kind: 'item', type: 'list' }];

const hasEnglishWord = hasWordIn(DEFAULT_CATALOG.en.chrome, 'Style');

export function UnwordedKeys({
  fields = SURFACES.flatMap((surface) => surfaceFields(surface, COMPOSITES)),
  hasWord = hasEnglishWord,
}: {
  readonly fields?: readonly CatalogField[];
  readonly hasWord?: (key: string, value: string | null) => boolean;
}) {
  const unworded = unwordedKeys(fields, hasWord);
  return (
    <section aria-labelledby="unworded-keys" className="p-4 pb-0">
      <h2 id="unworded-keys" className="m-0 mb-2 text-base font-semibold text-text">
        Keys without a word
      </h2>
      {unworded.length === 0 ? (
        <p className="m-0 text-sm text-muted">Every key and choice has a word.</p>
      ) : (
        <ul className="m-0 list-none p-0 text-sm text-text">
          {unworded.map(({ key, value }) => (
            <li key={`${key}: ${value}`}>
              <code>{value === null ? key : `${key}: ${value}`}</code>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
