// The rows of the keys of one object of the document, before anything draws them:
// which keys have one (`offeredFields`, `keyPlaces.ts`), the object's values, and
// what is said beside them (`keyWords.ts`). `KeyRows` draws them; a closed section
// asks them whether each can show its value.

import {
  type CatalogSurface,
  type ReadFn,
  type StyleSurface,
  surfaceFields,
  surfaceShape,
} from '@shojiku/designer-core';
import { record } from '../../wire/record';
import type { Translate } from '../styleLabels';
import { COMPOSITES } from './composites';
import { type FieldValues, partValues } from './fieldEdit';
import { type OfferedField, offeredFields } from './fieldOffer';
import { ownEditorKeys, sectionKeys } from './keyPlaces';
import { emptyWord, helpOf } from './keyWords';
import type { SchemaContext } from './widgetTypes';

/** The object the rows edit: `base` are the keys from the node at `path` down to
 * it (`['row']` under a table), none for that node itself. */
export interface KeyTarget {
  readonly surface: Exclude<CatalogSurface, StyleSurface>;
  readonly path: string;
  readonly base: readonly string[];
}

/** Which rows of which object. */
export interface KeyRowChoice {
  readonly target: KeyTarget;
  /** The rows of this section (`sectionKeys`); without it, those of the keys that
   * are in no section and have no editor. */
  readonly section?: string;
  /** The keys that do nothing where the object stands: one has a row only while it
   * is set, to be seen and removed. */
  readonly notOffered?: readonly string[];
}

/** What `SchemaFields` draws the rows from. */
export interface KeyRowList {
  readonly fields: readonly OfferedField[];
  readonly values: FieldValues;
  readonly context: SchemaContext;
}

/** The rows, or `undefined` where the object is written as something other than a
 * map: nothing can be written into it. The node at `path` has to be there, since an
 * op names it; what `base` leads to under it is made by the first edit. */
export function keyRowList(
  t: Translate,
  read: ReadFn,
  capabilities: readonly string[] | undefined,
  { target: { surface, path, base }, section, notOffered = [] }: KeyRowChoice,
): KeyRowList | undefined {
  const shape = surfaceShape(surface);
  const node = record(read(path));
  const values = node && partValues(node, base);
  if (values === undefined) {
    return undefined;
  }
  const offered = offeredFields({
    fields: surfaceFields(surface, COMPOSITES),
    own: values,
    capabilities,
    special: ownEditorKeys(shape),
    notOffered,
  });
  const sections = sectionKeys(shape);
  const placed = Object.values(sections).flat();
  return {
    fields:
      section === undefined
        ? offered.filter((field) => !placed.includes(field.key))
        : (sections[section] ?? []).flatMap((key) => offered.filter((field) => field.key === key)),
    values,
    context: {
      shape,
      unset: 'initial',
      capabilities,
      help: (key) => helpOf(t, shape, key),
      emptyWord: (key) => emptyWord(t, shape, key),
    },
  };
}
