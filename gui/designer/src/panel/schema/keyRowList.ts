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
 * it (`['row']` under a table), none for that node itself. An object of the
 * document itself (`['page']`) has no `path`, since no path names the root: its
 * keys start there, and an edit makes the maps on the way. */
export type KeyTarget = {
  readonly surface: Exclude<CatalogSurface, StyleSurface>;
  /** The capabilities an engine must have to take the object there; each of its keys
   * needs them too. */
  readonly needs?: readonly string[];
} & (
  | {
      readonly path: string;
      readonly base: readonly string[];
      /** The document does not parse without the object. */
      readonly required?: boolean;
    }
  | {
      readonly path?: undefined;
      readonly base: readonly [string, ...string[]];
      readonly required?: undefined;
    }
);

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

/** The keys of the object, or `undefined` where nothing can be written into it. The
 * node at a `path` has to be there, since an op names it. */
function targetValues(read: ReadFn, { path, base }: KeyTarget): FieldValues | undefined {
  if (path === undefined) {
    const [top] = base;
    return partValues({ [top]: read(top) }, base);
  }
  const node = record(read(path));
  return node && partValues(node, base);
}

/** The rows, or `undefined` where the object is written as something other than a
 * map: nothing can be written into it. */
export function keyRowList(
  t: Translate,
  read: ReadFn,
  capabilities: readonly string[] | undefined,
  { target, section, notOffered = [] }: KeyRowChoice,
): KeyRowList | undefined {
  const { surface, needs = [] } = target;
  const shape = surfaceShape(surface);
  const values = targetValues(read, target);
  if (values === undefined) {
    return undefined;
  }
  const offered = offeredFields({
    fields: surfaceFields(surface, COMPOSITES).map((field) => ({
      ...field,
      needs: [...needs, ...field.needs],
    })),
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
