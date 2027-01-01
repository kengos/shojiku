// What the rows of one style are drawn from, whoever holds its values: the document,
// or a form that writes them on save. Which keys get a row is `styleFields`'s; this
// adds what every style says of them. `keyRowList.ts` is the same for an object that
// is no style.

import { keyNeeds, type StyleSurface, surfaceShape } from '@shojiku/designer-core';
import { supports } from '../engineSupport';
import type { Translate } from '../styleLabels';
import type { KeyRowList } from './keyRowList';
import { emptyWord, helpOf } from './keyWords';
import { type StyleFieldsInput, styleFields } from './styleFields';
import type { SchemaContext } from './widgetTypes';

export interface StyleRowList extends KeyRowList {
  readonly surface: StyleSurface;
}

/** One style: where it is (`StyleFieldsInput`; what an engine needs to take it there
 * is `placeNeeds`'s to say), and what its rows show. */
export interface StyleRowSource extends Omit<StyleFieldsInput, 'needs'> {
  /** What the row of a key shows that has no value. */
  readonly unset: SchemaContext['unset'];
  /** The names the row of the font suggests. */
  readonly fontFamilies: readonly string[];
}

/** The capabilities an engine must have to take a style at `surface` at all, which each
 * of its keys needs too. Empty for a place as old as the styles. */
function placeNeeds(surface: StyleSurface): readonly string[] {
  switch (surface.kind) {
    case 'style':
      return keyNeeds('Template', 'styles');
    case 'defaultsStyle':
      return keyNeeds('Template', 'defaults');
    case 'itemStyle':
      return keyNeeds(`Item.${surface.type}`, 'style');
    case 'markStyle':
      return keyNeeds('TextMark', 'style');
    // The styles of a table's rows came to the engine with the table's own.
    case 'tableStyle':
      return placeNeeds({ kind: 'itemStyle', type: 'table' });
    default:
      return [];
  }
}

/** Whether the engine takes a style at `surface` at all: where it does not, nothing
 * there offers to write one. */
export function takesStyle(
  surface: StyleSurface,
  capabilities: readonly string[] | undefined,
): boolean {
  return supports(capabilities, placeNeeds(surface));
}

export function styleRowList(
  t: Translate,
  { unset, fontFamilies, ...input }: StyleRowSource,
): StyleRowList {
  const { surface, own, capabilities } = input;
  const shape = surfaceShape(surface);
  return {
    surface,
    fields: styleFields({ ...input, needs: placeNeeds(surface) }),
    values: own,
    context: {
      shape,
      unset,
      capabilities,
      refs: { font: fontFamilies },
      help: (key) => helpOf(t, shape, key),
      emptyWord: (key) => emptyWord(t, shape, key),
    },
  };
}
