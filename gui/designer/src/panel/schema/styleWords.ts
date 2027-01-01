// What the `?` of a style's row says about the row itself, beside its value.

import type { StyleSurface } from '@shojiku/designer-core';
import type { PartCascade } from '../../toolbar/effective';
import { styleOptionLabel, type Translate } from '../styleLabels';
import { opacityHelpAt } from '../styleSurfaces';
import { cascadeOr } from '../valueInEffect';
import { fieldLabel } from './fieldLabel';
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

/** What a key does at the place `surface`, which its label does not say: what an
 * opacity fades, and that one cell of a body row may not take its vertical alignment.
 * What an opacity of a named style fades depends on the item it is put on. */
function placeHelpKey(surface: StyleSurface, key: string): string | undefined {
  if (key === 'opacity') {
    return surface.kind === 'style' ? undefined : opacityHelpAt(surface);
  }
  const ofBody =
    surface.kind === 'tableStyle' && ['row', 'alternateRow', 'rule'].includes(surface.place);
  return ofBody && key === 'verticalAlign' ? 'panel.tableSection.verticalAlignHelp' : undefined;
}

/** The context of the rows of a place whose sections have no `?`: a row then says
 * itself what its key does there. */
export function withPlaceHelp(
  t: Translate,
  { surface, context }: { readonly surface: StyleSurface; readonly context: SchemaContext },
): SchemaContext {
  return {
    ...context,
    help: (key) => {
      const body = placeHelpKey(surface, key);
      const title = fieldLabel(t, context.shape, key);
      return body === undefined
        ? context.help?.(key)
        : { title: t('panel.section.helpLabel', { title }), body: t(body) };
    },
  };
}
