// What the rows of one place's style are drawn from: the keys that get one, the
// values written there, and what the place's cascade says about a key without
// one. A host lays the rows out and applies their edits.

import { type StyleSurface, surfaceShape } from '@shojiku/designer-core';
import { type CascadeContext, cascadeFor } from '../../toolbar/cascade';
import { effectiveValueIn } from '../../toolbar/effective';
import { record } from '../../wire/record';
import type { ItemPanelProps } from '../itemPanelProps';
import { VERTICAL_RL } from '../styleCondition';
import type { Translate } from '../styleLabels';
import type { FieldValues } from './fieldEdit';
import type { OfferedField } from './fieldOffer';
import { emptyWord, helpOf } from './keyWords';
import { styleFields } from './styleFields';
import { type StylePart, styleTarget } from './styleTarget';
import type { SchemaContext } from './widgetTypes';

export interface StyleRows {
  readonly surface: StyleSurface;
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

/** Whether the text of the place is vertical; `undefined` where a layer this
 * Designer does not know may say so. */
function verticalIn(cascade: CascadeContext): boolean | undefined {
  const { value, origin } = effectiveValueIn(cascade, 'writingMode');
  return origin === 'unknown' ? undefined : value === VERTICAL_RL;
}

/** The rows of a style of the item at `path`. */
export function styleRows(
  t: Translate,
  props: Pick<
    ItemPanelProps,
    'controller' | 'path' | 'floor' | 'capabilities' | 'onNavigateDefaults' | 'fontFamilies'
  >,
  { part, special = [] }: StyleRowsPlace,
): StyleRows {
  const { controller, path, capabilities } = props;
  const cascade = cascadeFor(controller.read, styleTarget(controller.read, path, part), props);
  const { surface } = cascade;
  const shape = surfaceShape(surface);
  const values = record(cascade.own.style) ?? {};
  return {
    surface,
    cascade,
    fields: styleFields({
      surface,
      own: values,
      capabilities,
      vertical: verticalIn(cascade),
      special,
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
    },
  };
}
