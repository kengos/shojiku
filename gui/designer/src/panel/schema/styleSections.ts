// The sections style keys are shown in, and the order of the keys in each. The
// catalog lists keys alphabetically by wire name, which reads as no order at
// all, so the Designer keeps this one table of key → section. It decides where
// a key is shown, never whether: a key in no section (one the engine has added
// since) is in `rest`, in the order it came.

import { type StyleSurface, surfaceKeys } from '@shojiku/designer-core';

export type StyleSectionId = 'text' | 'typesetting' | 'overflow' | 'fill' | 'opacity';

export interface StyleSectionSpec {
  readonly id: StyleSectionId;
  readonly titleKey: string;
  /** In display order. */
  readonly keys: readonly string[];
}

const OPACITY: StyleSectionSpec = {
  id: 'opacity',
  titleKey: 'panel.field.opacity',
  keys: ['opacity'],
};

/** The sections of the keys of a `Style`. */
export const STYLE_SECTIONS: readonly StyleSectionSpec[] = [
  {
    id: 'text',
    titleKey: 'panel.itemSection.text.title',
    keys: [
      'fontSize',
      'fontFamily',
      'fontWeight',
      'fontStyle',
      'textAlign',
      'lineHeight',
      'color',
      'letterSpacing',
      'textDecoration',
      'verticalAlign',
    ],
  },
  {
    id: 'typesetting',
    titleKey: 'panel.itemSection.typesetting.title',
    keys: [
      'writingMode',
      'textOrientation',
      'textCombineUpright',
      'lineBreak',
      'textSpacingTrim',
      'hangingPunctuation',
    ],
  },
  {
    id: 'overflow',
    titleKey: 'panel.itemSection.overflow.title',
    keys: ['textOverflow', 'overflow'],
  },
  {
    id: 'fill',
    titleKey: 'panel.itemSection.fill.title',
    keys: ['backgroundColor', 'borderWidth', 'borderStyle', 'borderColor', 'borderRadius'],
  },
  OPACITY,
];

/** The sections of `surface`. The style of a line is a shape of its own: all its
 * keys but the opacity are of its stroke, in the catalog's order. */
export function sectionsFor(surface: StyleSurface): readonly StyleSectionSpec[] {
  if (surface.kind !== 'lineStyle') {
    return STYLE_SECTIONS;
  }
  const keys = surfaceKeys(surface).filter((key) => !OPACITY.keys.includes(key));
  return [{ id: 'fill', titleKey: 'panel.field.line', keys }, OPACITY];
}

/** One section with the fields it shows. */
export interface StyleSection<F> {
  readonly id: StyleSectionId;
  readonly titleKey: string;
  readonly fields: readonly F[];
}

/** `fields` in their sections of `specs`, and the ones in none. A section with no
 * field is left out. */
export function sectionsOf<F extends { readonly key: string }>(
  fields: readonly F[],
  specs: readonly StyleSectionSpec[] = STYLE_SECTIONS,
): { readonly sections: readonly StyleSection<F>[]; readonly rest: readonly F[] } {
  const placed = new Set(specs.flatMap((section) => section.keys));
  return {
    sections: specs
      .map(({ id, titleKey, keys }) => ({
        id,
        titleKey,
        fields: keys.flatMap((key) => fields.filter((field) => field.key === key)),
      }))
      .filter((section) => section.fields.length > 0),
    rest: fields.filter((field) => !placed.has(field.key)),
  };
}
