// What the rows of one place's style are drawn from: the keys that get one, the
// values written there, and what the place's cascade says about a key without
// one. A host lays the rows out and applies their edits.

import { type StyleSurface, surfaceShape } from '@shojiku/designer-core';
import { type CascadeContext, cascadeFor } from '../../toolbar/cascade';
import { effectiveValueIn } from '../../toolbar/effective';
import { record } from '../../wire/record';
import type { ItemPanelProps } from '../itemPanelProps';
import type { Translate } from '../styleLabels';
import type { FieldValues } from './fieldEdit';
import type { OfferedField } from './fieldOffer';
import { emptyWord, helpOf } from './keyWords';
import { styleFields } from './styleFields';
import { styleTarget } from './styleTarget';
import type { SchemaContext } from './widgetTypes';

export interface StyleRows {
  readonly surface: StyleSurface;
  readonly cascade: CascadeContext;
  readonly fields: readonly OfferedField[];
  readonly values: FieldValues;
  readonly context: SchemaContext;
}

/** The rows of the style of the item at `path`. `special` are the keys a part of
 * the panel made for them edits. */
export function styleRows(
  t: Translate,
  props: Pick<
    ItemPanelProps,
    'controller' | 'path' | 'floor' | 'capabilities' | 'onNavigateDefaults'
  >,
  special: readonly string[],
): StyleRows {
  const { controller, path, capabilities } = props;
  const cascade = cascadeFor(controller.read, styleTarget(controller.read, path), props);
  const { surface } = cascade;
  const shape = surfaceShape(surface);
  const values = record(cascade.own.style) ?? {};
  return {
    surface,
    cascade,
    // No key of a place drawn here depends on a direction.
    fields: styleFields({ surface, own: values, capabilities, vertical: undefined, special }),
    values,
    context: {
      shape,
      unset: {
        effective: (key) => effectiveValueIn(cascade, key),
        onSource: props.onNavigateDefaults,
      },
      capabilities,
      help: (key) => helpOf(t, shape, key),
      emptyWord: (key) => emptyWord(t, shape, key),
    },
  };
}
