// What the rows of one place's style are drawn from: the keys that get one, the
// values written there, and what the place's cascade says about a key without
// one. A host lays the rows out and applies their edits (`styleEdit`).

import {
  itemKeyFacts,
  type StyleSurface,
  surfaceFields,
  surfaceShape,
} from '@shojiku/designer-core';
import { type CascadeContext, cascadeFor } from '../../toolbar/cascade';
import { effectiveValueIn } from '../../toolbar/effective';
import { record } from '../../wire/record';
import { charGridVertical } from '../charGridText';
import { supports } from '../engineSupport';
import type { ItemPanelProps } from '../itemPanelProps';
import { applyPanelOp } from '../model';
import { verticalIn } from '../styleCondition';
import { type Translate, verticalOptionLabel } from '../styleLabels';
import { COMPOSITES } from './composites';
import { type FieldEdit, type FieldValues, fieldEditOp } from './fieldEdit';
import type { OfferedField } from './fieldOffer';
import { emptyWord, helpOf } from './keyWords';
import { styleFields } from './styleFields';
import { type StylePart, styleTarget } from './styleTarget';
import type { SchemaContext } from './widgetTypes';

/** What the rows of a style are made from: the node, and the host it is edited in. */
export type StyleRowsProps = Pick<
  ItemPanelProps,
  'controller' | 'path' | 'floor' | 'capabilities' | 'onNavigateDefaults' | 'fontFamilies'
>;

export interface StyleRows {
  readonly surface: StyleSurface;
  /** The keys under the node's path that hold the style, which an edit writes to. */
  readonly base: readonly string[];
  readonly cascade: CascadeContext;
  readonly fields: readonly OfferedField[];
  readonly values: FieldValues;
  readonly context: SchemaContext;
}

export interface StyleRowsPlace {
  /** The style an item holds beside its own that the rows are of; its own without
   * it. */
  readonly part?: StylePart;
  /** The keys a part of the panel made for them edits. */
  readonly special?: readonly string[];
}

/** The capabilities an engine must have to take a style at `surface` at all, which each
 * of its keys needs too. */
function placeNeeds(surface: StyleSurface): readonly string[] | undefined {
  switch (surface.kind) {
    case 'itemStyle':
      return itemKeyFacts(surface.type, 'style')?.needs;
    case 'markStyle':
      return surfaceFields({ kind: 'shape', shape: 'TextMark' }, COMPOSITES).find(
        ({ key }) => key === 'style',
      )?.needs;
    // The styles of a table's rows came to the engine with the table's own.
    case 'tableStyle':
      return itemKeyFacts('table', 'style')?.needs;
    default:
      return undefined;
  }
}

/** Writes an edit of a row of `rows`, a style of the node at `path`. */
export const styleEdit =
  ({ controller, path }: Pick<StyleRowsProps, 'controller' | 'path'>, { base }: StyleRows) =>
  (edit: FieldEdit) =>
    applyPanelOp(controller, fieldEditOp(path, base, edit));

/** Whether the engine takes a style at `surface` at all: where it does not, nothing
 * there offers to write one. */
export function takesStyle(
  surface: StyleSurface,
  capabilities: readonly string[] | undefined,
): boolean {
  return supports(capabilities, placeNeeds(surface) ?? []);
}

/** The rows of a style of the item at `path`. */
export function styleRows(
  t: Translate,
  props: StyleRowsProps,
  { part, special = [] }: StyleRowsPlace,
): StyleRows {
  const { controller, path, capabilities } = props;
  const target = styleTarget(controller.read, path, part);
  const cascade = cascadeFor(controller.read, target, props);
  const { surface } = cascade;
  // The lines of manuscript paper run the way its own `writingMode` says, which is
  // no key of a style.
  const paper = surface.kind === 'itemStyle' && surface.type === 'char_grid';
  const vertical = paper ? charGridVertical(controller.read, path) : verticalIn(cascade);
  const shape = surfaceShape(surface);
  const values = record(cascade.own.style) ?? {};
  return {
    surface,
    base: target?.base ?? ['style'],
    cascade,
    fields: styleFields({
      surface,
      own: values,
      capabilities,
      vertical,
      special,
      needs: placeNeeds(surface),
    }),
    values,
    context: {
      shape,
      unset: {
        effective: (key) => effectiveValueIn(cascade, key),
        onSource: props.onNavigateDefaults,
      },
      capabilities,
      refs: { font: props.fontFamilies },
      help: (key) => helpOf(t, shape, key),
      emptyWord: (key) => emptyWord(t, shape, key),
      wording: paper && vertical ? verticalOptionLabel : undefined,
    },
  };
}
