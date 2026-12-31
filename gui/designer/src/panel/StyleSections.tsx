// The decoration tab of a type whose style keys are drawn from the key catalog:
// one collapsible section per style section that has a row (`styleFields`,
// `sectionsOf`), the named styles, and 「その他の設定」 for a key in no section.
// The border keeps its picture, inside the fill section; the keys it edits have
// no row of their own.

import { useRef } from 'react';
import { useI18n } from '../i18n/context';
import { cascadeFor } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { record } from '../wire/record';
import { borderEditorKeys } from './borderTypes';
import { ItemBorder } from './ItemBorder';
import { ItemSectionList } from './ItemSectionList';
import type { ItemPanelProps } from './itemPanelProps';
import type { ItemSection } from './itemTextSections';
import { applyPanelOp } from './model';
import { type FieldEdit, fieldEditOp } from './schema/fieldEdit';
import type { OfferedField } from './schema/fieldOffer';
import { emptyWord } from './schema/keyWords';
import { firstControl } from './schema/rowFocus';
import { SchemaDisclosure } from './schema/SchemaDisclosure';
import { hasUnshown, SchemaFields } from './schema/SchemaFields';
import { styleFields } from './schema/styleFields';
import { STYLE_SECTIONS, sectionsOf } from './schema/styleSections';
import { styleTarget } from './schema/styleTarget';
import type { SchemaContext } from './schema/widgetTypes';
import { styleNamesSection } from './styleNamesSection';
import { styleSectionSummary } from './styleSectionSummary';
import { opacityHelpKey } from './styleSurfaces';

export function StyleSections(props: ItemPanelProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const { controller, path, view, capabilities } = props;
  const { type } = view;
  const root = useRef<HTMLDivElement>(null);
  const underPicture = useRef<HTMLDivElement>(null);
  const cascade = cascadeFor(controller.read, styleTarget(controller.read, path), props);
  const values = record(cascade.own.style) ?? {};
  const picture = borderEditorKeys(capabilities);
  const { sections, rest } = sectionsOf(
    styleFields({
      surface: { kind: 'itemStyle', type },
      own: values,
      capabilities,
      // No type drawn here has text of its own, so no key depends on a direction.
      vertical: undefined,
      special: picture,
    }),
  );
  const context: SchemaContext = {
    shape: 'Style',
    unset: {
      effective: (key) => effectiveValueIn(cascade, key),
      onSource: props.onNavigateDefaults,
    },
    capabilities,
    help: (key) =>
      key === 'borderRadius'
        ? { title: t('help.borderRadius.title'), body: t('border.radiusHint') }
        : undefined,
    emptyWord: (key) => emptyWord(t, 'Style', key),
  };
  const onEdit = (edit: FieldEdit) => applyPanelOp(controller, fieldEditOp(path, ['style'], edit));
  /** The heading of the section at `index`, or of the one that took its place: one
   * always follows, the named styles'. */
  const heading = (index: number) => () => {
    // Asked after a click on a row, so the tab is mounted.
    const tab = root.current as HTMLDivElement;
    return tab.querySelectorAll<HTMLElement>('h3 > button')[index];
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
  const drawn = STYLE_SECTIONS.flatMap((spec) => {
    const fields = sections.find((section) => section.id === spec.id)?.fields ?? [];
    const pictured = spec.id === 'fill' && picture.length > 0;
    return fields.length > 0 || pictured ? [{ ...spec, fields, pictured }] : [];
  });
  const items = drawn.map(({ id, titleKey, keys, fields, pictured }, index): ItemSection => {
    const above = fields.filter((field) => field.key === 'backgroundColor');
    return {
      id: `item.${id}`,
      title: t(titleKey),
      summary: styleSectionSummary(
        i18n,
        {
          read: controller.read,
          path,
          type,
          own: (key) => effectiveValueIn(cascade, key).own,
          unshown: hasUnshown(fields, values, context),
        },
        id,
        keys,
      ),
      help: id === 'opacity' ? t(opacityHelpKey(type)) : undefined,
      body: pictured ? (
        <>
          {/* The rows go on under the picture. */}
          {rows(
            above,
            () => firstControl(underPicture.current as HTMLDivElement) ?? heading(index)(),
          )}
          <ItemBorder
            controller={controller}
            path={path}
            capabilities={capabilities}
            corners={false}
          />
          <div ref={underPicture}>
            {rows(
              fields.filter((field) => !above.includes(field)),
              heading(index),
            )}
          </div>
        </>
      ) : (
        rows(fields, heading(index))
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
