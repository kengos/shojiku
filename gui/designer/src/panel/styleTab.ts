// Which sections the decoration tab has for an item whose style keys are drawn from
// the key catalog, which rows each has, and what each says while it is closed.
// `StyleSections` draws them.

import { effectiveValueIn } from '../toolbar/effective';
import { borderEditorKeys, hasBorderBox } from './borderTypes';
import { RULING_KEYS } from './charGridInk';
import type { ItemPanelProps } from './itemPanelProps';
import type { OfferedField } from './schema/fieldOffer';
import { hasUnshown } from './schema/SchemaFields';
import { type StyleRows, styleRows } from './schema/styleRows';
import { type StyleSectionId, sectionsFor, sectionsOf } from './schema/styleSections';
import { styleSectionSummary } from './styleSectionSummary';
import type { SummaryI18n } from './tableContentSummaries';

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

export function styleTab(
  i18n: SummaryI18n,
  props: Parameters<typeof styleRows>[1] & { readonly view: Pick<ItemPanelProps['view'], 'type'> },
): StyleTab {
  const { controller, path, capabilities } = props;
  const { type } = props.view;
  const picture = hasBorderBox(type) ? borderEditorKeys(capabilities) : [];
  // The Layout tab edits the ruling of manuscript paper.
  const special = type === 'char_grid' ? RULING_KEYS : picture;
  const rows = styleRows(i18n.t, props, { special });
  const { cascade, values, context } = rows;
  const specs = sectionsFor(rows.surface);
  const { sections, rest } = sectionsOf(rows.fields, specs);
  const drawn = specs.flatMap(({ id, titleKey, keys }) => {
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
        shape: context.shape,
        fields,
        values,
        value: (key) => effectiveValueIn(cascade, key),
        wording: context.wording,
        unshown: hasUnshown(fields, values, context),
      },
      id,
      keys,
    );
    return [{ id, titleKey, fields, pictured, summary }];
  });
  return { rows, sections: drawn, rest };
}
