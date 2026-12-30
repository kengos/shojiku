// The value one style key is in effect with at a place of the document: what the
// page is drawn with, not just the place's own `style`, so a title that is bold
// through its named style shows B pressed (with where that comes from) instead of
// unpressed.
//
// `toolbar/cascade` reads the layers, in the order the engine's key catalog gives;
// this module resolves one key over them and says where the value comes from. If
// the inspect wire ever carries resolved style, the two are the code to delete.
//
// Ops stay minimal-wire: the toolbar's builders (toolbar/model) consult the
// `cascade` value (effective EXCLUDING the own layer) so toggling authors an
// own key only when the cascade does not already yield the target.

import {
  inertValues,
  type ReadFn,
  type StyleSurface,
  styleKeyBelow,
  surfaceFields,
  surfaceKeys,
} from '@shojiku/designer-core';
import { display } from '../panel/itemView';
import { styleTarget } from '../panel/schema/styleTarget';
import { belowOwn, type CascadeContext, type CascadeOptions, cascadeFor } from './cascade';
import { isBySide, ownValue, styleValue } from './styledNode';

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
// `header`, `row` and `table` = that part of the table a place is in; `inherited` =
// something further out. `unknown` = a place this Designer does not know may give
// the value, so there is none to show.
export type StyleOrigin =
  | 'own'
  | 'style'
  | 'header'
  | 'row'
  | 'table'
  | 'inherited'
  | 'default'
  | 'engine'
  | 'unknown'
  | 'unset';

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
  /** `value` is one for each side of a box, which is no text: `''` here does not
   * mean "unset". Absent for every other value. */
  readonly bySide?: true;
  /** Where `cascade` comes from: `origin`, but for an item that hides it with a
   * value of its own. */
  readonly cascadeOrigin: Exclude<StyleOrigin, 'own'>;
  /** The winning named style when `cascadeOrigin` is `'style'`, else `''`. */
  readonly cascadeStyleName: string;
  /** `bySide`, of `cascade`. */
  readonly cascadeBySide?: true;
}

export type EffectiveStyles = Readonly<Record<ToolbarStyleKey, EffectiveValue>>;

/** The origin of a value the layer `from` gives. */
const ORIGINS: Readonly<Record<string, EffectiveValue['cascadeOrigin']>> = {
  style: 'style',
  row: 'row',
  header: 'header',
  table: 'table',
  outer: 'inherited',
  defaults: 'default',
};

/** The value of a key without the place's own `style`, and where it comes from. */
export type Cascade = Pick<
  EffectiveValue,
  'cascade' | 'cascadeOrigin' | 'cascadeStyleName' | 'cascadeBySide'
>;

/** What one part of a place reads, by the key catalog's name for the part. */
export interface PartCascade extends Cascade {
  readonly part: string;
}

const NONE: Cascade = { cascade: '', cascadeOrigin: 'unset', cascadeStyleName: '' };

/** `true` where `raw`, a value of `key` on `surface`, is one for each side. */
function bySideOf(surface: StyleSurface, key: string, raw: unknown): true | undefined {
  // No composite is named: none of them is a value by side.
  const spec = () => surfaceFields(surface, new Set()).find((field) => field.key === key)?.spec;
  return isBySide(raw, spec) || undefined;
}

/** What each part of the place has for a key below the place's own `style`; at
 * least one. A key the place does not take has nothing there. */
export function partsBelow(ctx: CascadeContext, key: string): readonly PartCascade[] {
  if (!surfaceKeys(ctx.surface).includes(key)) {
    return [{ part: 'own', ...NONE }];
  }
  const below = styleKeyBelow(ctx.surface, key);
  const inert = inertValues(ctx.surface, key);
  // The floor is under the document's defaults, so a key that is looked up
  // nowhere has none.
  const start: Cascade =
    below.length > 0 && Object.hasOwn(ctx.floor, key)
      ? { ...NONE, cascade: display(ctx.floor[key]), cascadeOrigin: 'engine' }
      : NONE;
  return belowOwn(ctx, { key, below }).map(({ part, raw, from, styleName }) => {
    const cascade = styleValue(key, raw);
    // A value that is drawn like the initial one replaces what is under it, and
    // is not one to show.
    return from === null || inert.includes(cascade)
      ? { part, ...start }
      : {
          part,
          cascade,
          cascadeOrigin: ORIGINS[from] ?? 'unknown',
          cascadeStyleName: styleName,
          cascadeBySide: bySideOf(ctx.surface, key, raw),
        };
  });
}

/** One style key's cascade-effective value over a prepared context, shared by the
 * format toolbar (`effectiveStyles`, the fixed `TOOLBAR_STYLE_KEYS`) and the
 * property panel. The own style wins; what is below it is `belowOwn`'s. */
export function effectiveValueIn(ctx: CascadeContext, key: string): EffectiveValue {
  const raw = ownValue(ctx.own, key);
  const own = styleValue(key, raw);
  // A field shows what the first part reads: a column of text, its body cells.
  const [{ part: _, ...below }] = partsBelow(ctx, key);
  const bySide = bySideOf(ctx.surface, key, raw);
  return own !== '' || bySide
    ? { value: own, own, origin: 'own', styleName: '', bySide, ...below }
    : {
        value: below.cascade,
        own: '',
        origin: below.cascadeOrigin,
        styleName: below.cascadeStyleName,
        bySide: below.cascadeBySide,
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
