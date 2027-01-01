// The rows (`StyleRowList`) of a style of one item: it reads the style where the item
// holds it, and says of a key without a value what the place's cascade says. A host
// lays the rows out and applies their edits (`styleEdit`).

import { type CascadeContext, cascadeFor } from '../../toolbar/cascade';
import { effectiveValueIn } from '../../toolbar/effective';
import { record } from '../../wire/record';
import { charGridVertical } from '../charGridText';
import type { ItemPanelProps } from '../itemPanelProps';
import { applyPanelOp } from '../model';
import { verticalIn } from '../styleCondition';
import { type Translate, verticalOptionLabel } from '../styleLabels';
import { type FieldEdit, fieldEditOp } from './fieldEdit';
import { type StyleRowList, styleRowList } from './styleRowList';
import { type StylePart, styleBase, styleTarget } from './styleTarget';

/** What the rows of a style are made from: the node, and the host it is edited in. */
export type StyleRowsProps = Pick<
  ItemPanelProps,
  'controller' | 'path' | 'floor' | 'capabilities' | 'onNavigateDefaults' | 'fontFamilies'
>;

export interface StyleRows extends StyleRowList {
  /** The keys under the node's path that hold the style, which an edit writes to. */
  readonly base: readonly string[];
  readonly cascade: CascadeContext;
}

export interface StyleRowsPlace {
  /** The style an item holds beside its own that the rows are of; its own without
   * it. */
  readonly part?: StylePart;
  /** The keys a part of the panel made for them edits. */
  readonly special?: readonly string[];
}

/** Writes an edit of a row of `rows`, a style of the node at `path`. */
export const styleEdit =
  ({ controller, path }: Pick<StyleRowsProps, 'controller' | 'path'>, { base }: StyleRows) =>
  (edit: FieldEdit) =>
    applyPanelOp(controller, fieldEditOp(path, base, edit));

/** The rows of a style of the item at `path`. */
export function styleRows(
  t: Translate,
  props: StyleRowsProps,
  { part, special }: StyleRowsPlace,
): StyleRows {
  const { controller, path, capabilities } = props;
  const target = styleTarget(controller.read, path, part);
  const cascade = cascadeFor(controller.read, target, props);
  const { surface } = cascade;
  // The lines of manuscript paper run the way its own `writingMode` says, which is
  // no key of a style.
  const paper = surface.kind === 'itemStyle' && surface.type === 'char_grid';
  const vertical = paper ? charGridVertical(controller.read, path) : verticalIn(cascade);
  const rows = styleRowList(t, {
    surface,
    own: record(cascade.own.style) ?? {},
    capabilities,
    vertical,
    special,
    unset: {
      effective: (key) => effectiveValueIn(cascade, key),
      onSource: props.onNavigateDefaults,
    },
    fontFamilies: props.fontFamilies,
  });
  return {
    ...rows,
    base: styleBase(part),
    cascade,
    context: {
      ...rows.context,
      wording: paper && vertical ? verticalOptionLabel : undefined,
    },
  };
}
