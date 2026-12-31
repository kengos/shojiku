// What the rows of one place's style are drawn from: the keys that get one, the
// values written there, and what the place's cascade says about a key without
// one. A host lays the rows out and applies their edits.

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
import type { ItemPanelProps } from '../itemPanelProps';
import { verticalIn } from '../styleCondition';
import { type Translate, verticalOptionLabel } from '../styleLabels';
import { COMPOSITES } from './composites';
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

/** The capabilities an engine must have to take a style at `surface` at all, which each
 * of its keys needs too. */
export function placeNeeds(surface: StyleSurface): readonly string[] | undefined {
  switch (surface.kind) {
    case 'itemStyle':
      return itemKeyFacts(surface.type, 'style')?.needs;
    case 'markStyle':
      return surfaceFields({ kind: 'shape', shape: 'TextMark' }, COMPOSITES).find(
        ({ key }) => key === 'style',
      )?.needs;
    default:
      return undefined;
  }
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
  // The lines of manuscript paper run the way its own `writingMode` says, which is
  // no key of a style.
  const paper = surface.kind === 'itemStyle' && surface.type === 'char_grid';
  const vertical = paper ? charGridVertical(controller.read, path) : verticalIn(cascade);
  const shape = surfaceShape(surface);
  const values = record(cascade.own.style) ?? {};
  return {
    surface,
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
