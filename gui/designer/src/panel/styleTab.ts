// Which sections the decoration tab has for an item whose style keys are drawn from
// the key catalog, which rows each has, and what each says while it is closed.
// `StyleSections` draws them.

import { effectiveValueIn } from '../toolbar/effective';
import { borderEditorKeys, hasBorderBox } from './borderTypes';
import { RULING_KEYS } from './charGridInk';
import { supports } from './engineSupport';
import type { ItemPanelProps } from './itemPanelProps';
import type { OfferedField } from './schema/fieldOffer';
import { placeNeeds, type StyleRows, styleRows } from './schema/styleRows';
import { type StyleSectionId, sectionsFor, sectionsOf } from './schema/styleSections';
import { styleSectionSummary } from './styleSectionSummary';
import type { SummaryI18n } from './tableContentSummaries';
import { TABLE_FILL } from './tableKeyRows';

export interface StyleTabSection {
  readonly id: StyleSectionId;
  readonly titleKey: string;
  readonly fields: readonly OfferedField[];
  /** Whether the picture of the border is in it. */
  readonly pictured: boolean;
  readonly summary: string;
}

export interface StyleTab {
  readonly rows: StyleRows;
  readonly sections: readonly StyleTabSection[];
  /** The fields of the keys in no section. */
  readonly rest: readonly OfferedField[];
}

/** The keys an item of `type` has no row for, since another part of the panel edits
 * them. The Layout tab edits the ruling of manuscript paper, and the fill of a table is
 * with its look (`tableFillRow`). */
function specialKeys(type: string, picture: readonly string[]): readonly string[] {
  switch (type) {
    case 'char_grid':
      return RULING_KEYS;
    case 'table':
      return [...picture, TABLE_FILL];
    default:
      return picture;
  }
}

/** The keys the picture of the border edits; none where there is no picture: on an item
 * without a border box, and with an engine that has no border or takes no `style` on the
 * item. */
function pictureKeys(type: string, capabilities: readonly string[] | undefined): readonly string[] {
  const needs = placeNeeds({ kind: 'itemStyle', type }) ?? [];
  return supports(capabilities, needs) && hasBorderBox(type) ? borderEditorKeys(capabilities) : [];
}

export function styleTab(
  i18n: SummaryI18n,
  props: Parameters<typeof styleRows>[1] & { readonly view: Pick<ItemPanelProps['view'], 'type'> },
): StyleTab {
  const { controller, path, capabilities } = props;
  const { type } = props.view;
  const picture = pictureKeys(type, capabilities);
  const rows = styleRows(i18n.t, props, { special: specialKeys(type, picture) });
  const { cascade, values, context } = rows;
  const specs = sectionsFor(rows.surface);
  const { sections, rest } = sectionsOf(rows.fields, specs);
  const drawn = specs.flatMap(({ id, titleKey }) => {
    const fields = sections.find((section) => section.id === id)?.fields ?? [];
    const pictured = id === 'fill' && picture.length > 0;
    if (fields.length === 0 && !pictured) {
      return [];
    }
    const summary = styleSectionSummary(
      i18n,
      {
        read: controller.read,
        path,
        type,
        rows: { fields, values, context },
        picture,
        value: (key) => effectiveValueIn(cascade, key),
      },
      id,
    );
    return [{ id, titleKey, fields, pictured, summary }];
  });
  return { rows, sections: drawn, rest };
}
