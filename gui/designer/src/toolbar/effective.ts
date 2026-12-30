// Cascade-EFFECTIVE style resolution for the format toolbar: what the
// selected item actually renders with, not just its own `style` keys — so a
// title bolded via its named style shows B pressed (with a "from style" hint)
// instead of lying unpressed. A bounded GUI-side mirror of the engine cascade
// (docs/engine/style.md, low → high): engine default ← inherited ancestor ←
// named styles in listed order (later wins) ← inline style. The ancestors are the
// own+named styles of what the item sits in, nearest first: `container` items, a
// repeat's `cell`, a card's `item` and, inside a table column's `cell`, that cell,
// the column, the table's `row` and the table. The ancestors and `defaults.style`
// apply to inherited properties only. If the inspect wire ever carries resolved
// style, this walk is the code to delete.
//
// The layers themselves are gathered by `toolbar/cascade`; this module is the
// per-key RESOLUTION over them.
//
// Ops stay minimal-wire: the toolbar's builders (toolbar/model) consult the
// `cascade` value (effective EXCLUDING the own layer) so toggling authors an
// own key only when the cascade does not already yield the target.

import {
  type Below,
  type ReadFn,
  type StyleSurface,
  styleKeyBelow,
  styleKeyFacts,
} from '@shojiku/designer-core';
import { display } from '../panel/itemView';
import { styleTarget } from '../panel/schema/styleTarget';
import { belowOwn, type CascadeContext, type CascadeOptions, cascadeFor } from './cascade';
import { ownValue, styleValue } from './styledNode';

/** The style keys the toolbar renders/edits. */
export const TOOLBAR_STYLE_KEYS = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'textAlign',
  'color',
  'backgroundColor',
] as const;
export type ToolbarStyleKey = (typeof TOOLBAR_STYLE_KEYS)[number];

// `default` = a value authored in `defaults.style`; `engine` = the engine's own
// built-in default (the floor below `defaults.style` — an unset inherited key
// still renders with a real value, and the toolbar/panel show it as the default origin).
export type StyleOrigin = 'own' | 'style' | 'inherited' | 'default' | 'engine' | 'unset';

export interface EffectiveValue {
  /** The cascade-resolved display value (`''` = unset everywhere — the
   * engine default applies). */
  readonly value: string;
  /** The resolved value EXCLUDING the item's own `style` layer — what the
   * item would render with if its own key were removed. */
  readonly cascade: string;
  /** The item's own `style` value (`''` = absent). */
  readonly own: string;
  /** Where `value` comes from. */
  readonly origin: StyleOrigin;
  /** The winning named style when `origin` is `'style'`, else `''`. */
  readonly styleName: string;
  /** Where `cascade` comes from: `origin`, but for an item that hides it with a
   * value of its own. */
  readonly cascadeOrigin: Exclude<StyleOrigin, 'own'>;
  /** The winning named style when `cascadeOrigin` is `'style'`, else `''`. */
  readonly cascadeStyleName: string;
}

export type EffectiveStyles = Readonly<Record<ToolbarStyleKey, EffectiveValue>>;

/** The origin of a value the layer `from` gives. */
const ORIGINS: Readonly<Record<string, EffectiveValue['cascadeOrigin']>> = {
  style: 'style',
  row: 'inherited',
  header: 'inherited',
  table: 'inherited',
  outer: 'inherited',
  defaults: 'default',
};

/** What a key has below the place's own `style`, as the first of its parts reads
 * it: a column shows what its body cells have. */
function cascadeOf(
  ctx: CascadeContext,
  key: string,
): Pick<EffectiveValue, 'cascade' | 'cascadeOrigin' | 'cascadeStyleName'> {
  const below = belowToday(ctx.surface, key);
  const [{ raw, from, styleName }] = belowOwn(ctx, { key, below });
  if (from !== null) {
    return {
      cascade: styleValue(key, raw),
      cascadeOrigin: ORIGINS[from] ?? 'unset',
      cascadeStyleName: styleName,
    };
  }
  // The floor is under the document's defaults, so a key that is looked up
  // nowhere has none.
  return below.length > 0 && Object.hasOwn(ctx.floor, key)
    ? { cascade: display(ctx.floor[key]), cascadeOrigin: 'engine', cascadeStyleName: '' }
    : { cascade: '', cascadeOrigin: 'unset', cascadeStyleName: '' };
}

/** The layers of `key` as the panel has shown them until now: every column like
 * one of text, and of the keys that are not inherited only a table's vertical
 * alignment. */
function belowToday(surface: StyleSurface, key: string): readonly Below[] {
  if (styleKeyFacts(key)?.inherited !== true && key !== 'verticalAlign') {
    return [];
  }
  return styleKeyBelow(
    surface.kind === 'columnStyle' ? { kind: 'columnStyle', content: 'text' } : surface,
    key,
  );
}

/** One style key's cascade-effective value over a prepared context, shared by the
 * format toolbar (`effectiveStyles`, the fixed `TOOLBAR_STYLE_KEYS`) and the
 * property panel. The own style wins; what is below it is `belowOwn`'s. */
export function effectiveValueIn(ctx: CascadeContext, key: string): EffectiveValue {
  const own = styleValue(key, ownValue(ctx.own, key));
  const below = cascadeOf(ctx, key);
  return own !== ''
    ? { value: own, own, origin: 'own', styleName: '', ...below }
    : {
        value: below.cascade,
        own: '',
        origin: below.cascadeOrigin,
        styleName: below.cascadeStyleName,
        ...below,
      };
}

/** Resolve the toolbar keys' effective values for the node at `path`. */
export function effectiveStyles(
  read: ReadFn,
  path: string,
  options?: CascadeOptions,
): EffectiveStyles {
  const ctx = cascadeFor(read, styleTarget(read, path), options);
  const out = {} as Record<ToolbarStyleKey, EffectiveValue>;
  for (const key of TOOLBAR_STYLE_KEYS) {
    out[key] = effectiveValueIn(ctx, key);
  }
  return out;
}
