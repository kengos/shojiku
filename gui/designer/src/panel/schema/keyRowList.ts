// The rows of the keys of one object of the document, before anything draws them:
// which keys have one (`offeredFields`, `keyPlaces.ts`), the object's values, and
// what is said beside them (`keyWords.ts`). `KeyRows` draws them; a closed section
// asks them whether each can show its value.

import { type ReadFn, surfaceFields, surfaceKeys, surfaceShape } from '@shojiku/designer-core';
import { record } from '../../wire/record';
import type { Translate } from '../styleLabels';
import { COMPOSITES } from './composites';
import { type FieldValues, partValues } from './fieldEdit';
import { type OfferedField, offeredFields } from './fieldOffer';
import { ownEditorKeys, sectionKeys } from './keyPlaces';
import type { KeyTarget } from './keyTarget';
import { emptyWord, helpOf } from './keyWords';
import type { SchemaContext } from './widgetTypes';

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

/** The keys of the document itself that have no editor of their own: `sections` alone
 * holds all the content. */
function documentValues(read: ReadFn, { surface }: KeyTarget): FieldValues {
  const edited = ownEditorKeys(surfaceShape(surface));
  const keys = surfaceKeys(surface).filter((key) => !edited.includes(key));
  return Object.fromEntries(keys.map((key) => [key, read(key)]));
}

/** The keys of the object, or `undefined` where nothing can be written into it. The
 * node at a `path` has to be there, since an op names it. */
function targetValues(read: ReadFn, target: KeyTarget): FieldValues | undefined {
  const { path, base } = target;
  if (path !== undefined) {
    const node = record(read(path));
    return node && partValues(node, base);
  }
  // No path names the document itself.
  const [top] = base;
  return top === undefined ? documentValues(read, target) : partValues({ [top]: read(top) }, base);
}

/** Whether the object can be written into. Without it there are no rows, and a form
 * leaves out what it shows beside them too. */
export function isWritable(read: ReadFn, target: KeyTarget): boolean {
  return targetValues(read, target) !== undefined;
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
