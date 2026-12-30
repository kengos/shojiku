// The words the catalog-driven fields still lack, worked out from the fields. A
// field without them works, under its key's own name (`fieldLabel`) and with its
// choices' own spellings (`styleOptionLabel`). The gallery page lists them.

import type { CatalogField } from '@shojiku/designer-core';
import { styleOptionLabel } from '../styleLabels';
import { fieldLabel } from './fieldLabel';
import { editedField } from './widgets';

/** A key without a label (`value` is `null`), or one of its choices without a
 * word. */
export interface Unworded {
  readonly key: string;
  readonly value: string | null;
}

/** The words `field` draws: its label, those of its choices, and those of the
 * fields inside it. */
function wordsOf(field: CatalogField): readonly Unworded[] {
  const { key, spec } = editedField(field);
  return [
    { key, value: null },
    ...(spec.kind === 'enum' ? spec.values.map((value) => ({ key, value })) : []),
    ...(spec.kind === 'map' ? spec.entry.flatMap(wordsOf) : []),
  ];
}

/** Whether the string table `chrome` holds the string that the label of `key` of `shape`
 * (`value` `null`), or the word of one of its choices, is read from. A choice
 * that names a string the table lacks has no word. */
export function hasWordIn(chrome: Readonly<Record<string, string>>, shape: string) {
  return (key: string, value: string | null): boolean => {
    let found = false;
    const probe = (id: string) => {
      found = Object.hasOwn(chrome, id);
      return id;
    };
    if (value === null) {
      fieldLabel(probe, shape, key);
    } else {
      styleOptionLabel(probe, key, value);
    }
    return found;
  };
}

/** What `fields` draw and `hasWord` has no word for, each once, in field order. */
export function unwordedKeys(
  fields: readonly CatalogField[],
  hasWord: (key: string, value: string | null) => boolean,
): readonly Unworded[] {
  const missing = fields.flatMap(wordsOf).filter(({ key, value }) => !hasWord(key, value));
  return missing.filter(
    ({ key, value }, index) =>
      missing.findIndex((other) => other.key === key && other.value === value) === index,
  );
}
