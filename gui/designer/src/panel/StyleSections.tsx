// The decoration tab of a type whose style keys are drawn from the key catalog:
// one collapsible section per style section that has a row (`styleTab`), the named
// styles, and 「その他の設定」 for a key in no section.
// The border of a box keeps its picture, inside the fill section; the keys it
// edits have no row of their own, nor have those of a ruling, which is edited on
// another tab.

import { useRef } from 'react';
import { useI18n } from '../i18n/context';
import { ItemBorder } from './ItemBorder';
import { type ItemSection, ItemSectionList } from './ItemSectionList';
import type { ItemPanelProps } from './itemPanelProps';
import { MarkVerticalNote } from './MarkVerticalNote';
import { applyPanelOp } from './model';
import { type FieldEdit, fieldEditOp } from './schema/fieldEdit';
import type { OfferedField } from './schema/fieldOffer';
import { firstControl } from './schema/rowFocus';
import { SchemaDisclosure } from './schema/SchemaDisclosure';
import { SchemaFields } from './schema/SchemaFields';
import { styleNamesSection } from './styleNamesSection';
import { sectionHelp } from './styleSurfaces';
import { styleTab } from './styleTab';

export function StyleSections(props: ItemPanelProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const { controller, path, capabilities } = props;
  const { type } = props.view;
  const root = useRef<HTMLDivElement>(null);
  const underPicture = useRef<HTMLDivElement>(null);
  const {
    rows: { values, context },
    sections,
    rest,
  } = styleTab(i18n, props);
  const onEdit = (edit: FieldEdit) => applyPanelOp(controller, fieldEditOp(path, ['style'], edit));
  /** The heading of the section at `index`, or of the one that took its place; of
   * the last one where none follows. */
  const heading = (index: number) => () => {
    // Asked after a click on a row, so the tab is mounted.
    const tab = root.current as HTMLDivElement;
    const headings = Array.from(tab.querySelectorAll<HTMLElement>('h3 > button'));
    return headings[index] ?? headings.at(-1);
  };
  const rows = (fields: readonly OfferedField[], fallbackFocus: () => HTMLElement | undefined) => (
    <SchemaFields
      fields={fields}
      values={values}
      context={context}
      onEdit={onEdit}
      fallbackFocus={fallbackFocus}
    />
  );
  const items = sections.map(({ id, titleKey, fields, pictured, summary }, index): ItemSection => {
    const above = fields.filter((field) => field.key === 'backgroundColor');
    return {
      id: `item.${id}`,
      title: t(titleKey),
      summary,
      help: sectionHelp(t, id, type),
      body: pictured ? (
        <>
          {/* The rows go on under the picture. */}
          {rows(
            above,
            () => firstControl(underPicture.current as HTMLDivElement) ?? heading(index)(),
          )}
          <ItemBorder controller={controller} path={path} capabilities={capabilities} />
          <div ref={underPicture}>
            {rows(
              fields.filter((field) => !above.includes(field)),
              heading(index),
            )}
          </div>
        </>
      ) : (
        <>
          {rows(fields, heading(index))}
          {id === 'typesetting' && type === 'text' ? (
            <MarkVerticalNote read={controller.read} path={path} />
          ) : null}
        </>
      ),
    };
  });
  return (
    <div ref={root}>
      <ItemSectionList type={type} sections={[...items, ...styleNamesSection(props, i18n)]} />
      <SchemaDisclosure
        fields={rest}
        values={values}
        context={context}
        onEdit={onEdit}
        fallbackFocus={heading(items.length)}
      />
    </div>
  );
}
