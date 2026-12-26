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

import { type ReadFn, styleKeyFacts } from '@shojiku/designer-core';
import { display } from '../panel/itemView';
import { record } from '../wire/record';
import { type CascadeContext, cascadeContext, levelValue, namedValue, styleValue } from './cascade';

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

/** One style key's cascade-effective value over a prepared context — THE mirror
 * of the engine cascade (docs/engine/style.md), shared by the format toolbar
 * (`effectiveStyles`, the fixed `TOOLBAR_STYLE_KEYS`) and the property panel
 * (its full `STYLE_FIELDS` set). Never a second cascade. The own layer wins;
 * below it, named styles (later wins), then — only for a key the engine inherits —
 * the ancestor layers innermost-out, then `defaults.style`. */
export function effectiveValueIn(ctx: CascadeContext, key: string): EffectiveValue {
  const own = styleValue(key, record(ctx.item.style)?.[key]);
  let cascade = '';
  let cascadeOrigin: EffectiveValue['cascadeOrigin'] = 'unset';
  let cascadeStyleName = '';
  const named = namedValue(ctx.item, ctx.registry, key);
  if (named !== null) {
    cascade = named.value;
    cascadeOrigin = 'style';
    cascadeStyleName = named.styleName;
  } else if (styleKeyFacts(key)?.inherited === true) {
    for (const ancestor of ctx.ancestors) {
      const inherited = levelValue(ancestor, ctx.registry, key);
      if (inherited !== '') {
        cascade = inherited;
        cascadeOrigin = 'inherited';
        break;
      }
    }
    if (cascade === '') {
      const fromDefaults = styleValue(key, ctx.defaults[key]);
      if (fromDefaults !== '') {
        cascade = fromDefaults;
        cascadeOrigin = 'default';
      } else if (Object.hasOwn(ctx.floor, key)) {
        // The engine-default floor: own-property access only (the key is closed
        // vocab, but the floor map is guarded regardless). A present floor
        // entry is a real value, so an unset inherited key shows the default origin.
        cascade = display(ctx.floor[key]);
        cascadeOrigin = 'engine';
      }
    }
  }
  const below = { cascade, cascadeOrigin, cascadeStyleName };
  return own !== ''
    ? { value: own, own, origin: 'own', styleName: '', ...below }
    : { value: cascade, own: '', origin: cascadeOrigin, styleName: cascadeStyleName, ...below };
}

/** Resolve the toolbar keys' effective values for the item at `path`, over the
 * optional engine-default `floor` (an unset inherited key resolves to its real
 * engine default with origin `engine`). */
export function effectiveStyles(
  read: ReadFn,
  path: string,
  floor?: Readonly<Record<string, unknown>>,
): EffectiveStyles {
  const ctx = cascadeContext(read, path, floor);
  const out = {} as Record<ToolbarStyleKey, EffectiveValue>;
  for (const key of TOOLBAR_STYLE_KEYS) {
    out[key] = effectiveValueIn(ctx, key);
  }
  return out;
}
