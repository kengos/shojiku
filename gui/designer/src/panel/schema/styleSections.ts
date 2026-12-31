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

/** A section of a `Style`. */
export interface StyleKeySection extends StyleSectionSpec {
  /** The ones of `keys` that are set most often, in the same order: a form
   * without collapsible sections shows them first. */
  readonly usual: readonly string[];
}

const OPACITY: StyleKeySection = {
  id: 'opacity',
  titleKey: 'panel.field.opacity',
  keys: ['opacity'],
  usual: [],
};

/** The sections of the keys of a `Style`. */
export const STYLE_SECTIONS: readonly StyleKeySection[] = [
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
    usual: [
      'fontSize',
      'fontFamily',
      'fontWeight',
      'fontStyle',
      'textAlign',
      'lineHeight',
      'color',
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
    usual: [],
  },
  {
    id: 'overflow',
    titleKey: 'panel.itemSection.overflow.title',
    keys: ['textOverflow', 'overflow'],
    usual: [],
  },
  {
    id: 'fill',
    titleKey: 'panel.itemSection.fill.title',
    keys: ['backgroundColor', 'borderWidth', 'borderStyle', 'borderColor', 'borderRadius'],
    usual: ['backgroundColor'],
  },
  OPACITY,
];

/** The sections of `surface`. The style of a line is a shape of its own: all its
 * keys but the opacity are of its stroke, in the catalog's order. Manuscript paper
 * has a ruling in place of a border, which another tab edits. */
export function sectionsFor(surface: StyleSurface): readonly StyleSectionSpec[] {
  if (surface.kind === 'itemStyle' && surface.type === 'char_grid') {
    return STYLE_SECTIONS.map((section) =>
      section.id === 'fill' ? { ...section, titleKey: 'panel.itemSection.fill.fillOnly' } : section,
    );
  }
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

/** `fields` for a form without collapsible sections: the usual ones of all
 * sections in display order, and the others in the order they came. */
export function usualFirst<F extends { readonly key: string }>(
  fields: readonly F[],
): { readonly usual: readonly F[]; readonly others: readonly F[] } {
  const usual = STYLE_SECTIONS.flatMap((section) => section.usual).flatMap((key) =>
    fields.filter((field) => field.key === key),
  );
  return { usual, others: fields.filter((field) => !usual.includes(field)) };
}
