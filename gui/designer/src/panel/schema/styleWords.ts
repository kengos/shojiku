// What the `?` of a style's row says about the row itself, beside its value.

import type { CascadeContext } from '../../toolbar/cascade';
import { effectiveValueIn, type PartCascade, partsBelow } from '../../toolbar/effective';
import { surfaceDefault } from '../engineDefaults';
import { styleOptionLabel, type Translate } from '../styleLabels';
import { opacityHelpAt } from '../styleSurfaces';
import { cascadeOr } from '../valueInEffect';
import { fieldLabel } from './fieldLabel';
import type { StyleRowList } from './styleRowList';
import type { SchemaContext } from './widgetTypes';

/** The row shows what the first part of the place reads. Where the heading reads
 * another value, this says which. Nothing is said over a value of the place's own
 * (`own`), which reaches both, nor where either value cannot be told.
 * `initial`: the value the engine starts the key at. */
export function helpFor(
  t: Translate,
  key: string,
  own: string,
  parts: readonly PartCascade[],
  initial: string,
): string | undefined {
  const [shown, heading] = [parts[0], parts.find(({ part }) => part === 'label')].map(
    (part) => part && cascadeOr(part, initial).cascade,
  );
  return own !== '' || !shown || !heading || shown === heading
    ? undefined
    : t('panel.column.labelValue', { value: styleOptionLabel(t, key, heading) });
}

/** A style whose rows are drawn. `cascade`: what its place reads below it; without it
 * for a style that is at no place, such as a named one. */
export type WordedStyle = StyleRowList & { readonly cascade?: CascadeContext };

/** What the parts of the place do with a key: that the column's header label alone
 * reads it, and what the label shows where it is not what the row shows. */
function partsHelp(
  t: Translate,
  { surface, cascade }: Pick<WordedStyle, 'surface' | 'cascade'>,
  key: string,
) {
  if (cascade === undefined) {
    return {};
  }
  const parts = partsBelow(cascade, key);
  return {
    only: parts.every(({ part }) => part === 'label') ? t('panel.column.labelOnly') : undefined,
    label: helpFor(t, key, effectiveValueIn(cascade, key).own, parts, surfaceDefault(surface, key)),
  };
}

/** What a key does at the place, which its label does not say, a sentence each: what an
 * opacity fades (of a named style that depends on the item it is put on); what the parts
 * of the place do with it; and that text that runs vertically does not take its vertical
 * alignment. */
function placeHelp(
  t: Translate,
  place: Pick<WordedStyle, 'surface' | 'cascade'>,
  key: string,
): readonly string[] {
  const { surface } = place;
  if (key === 'opacity') {
    return surface.kind === 'style' ? [] : [t(opacityHelpAt(surface))];
  }
  const ofCells =
    surface.kind === 'columnStyle' ||
    (surface.kind === 'tableStyle' && ['row', 'alternateRow', 'rule'].includes(surface.place));
  const { only, label } = partsHelp(t, place, key);
  return [
    only,
    ofCells && key === 'verticalAlign' ? t('panel.tableSection.verticalAlignHelp') : undefined,
    label,
  ].filter((sentence) => sentence !== undefined);
}

/** The context of the rows of a place whose sections have no `?`: a row then says
 * itself what its key does there. */
export function withPlaceHelp(
  t: Translate,
  place: Pick<WordedStyle, 'surface' | 'cascade' | 'context'>,
): SchemaContext {
  const { context } = place;
  return {
    ...context,
    help: (key) => {
      const body = placeHelp(t, place, key);
      const title = fieldLabel(t, context.shape, key);
      return body.length === 0
        ? context.help?.(key)
        : { title: t('panel.section.helpLabel', { title }), body: body.join('\n') };
    },
  };
}
