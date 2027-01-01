// A table's decoration tab, as collapsible sections in the order the engine
// layers a table's look: its look as a whole (open at first), the keys of its own
// style from the key catalog (`styleTab`: the text every cell inherits, its vertical
// writing and line breaking, the grid or frame border as a picture), the header row,
// the body rows, the conditional rules, the named styles, and 「その他の設定」 for a
// style key in no section. `StyleSection` routes a table here; every other type has
// `StyleSections`.
//
// A section with nothing to show on this engine is not rendered at all — an empty
// section would be a heading that opens onto nothing.

import { useRef } from 'react';
import { useI18n } from '../i18n/context';
import { BorderEditor } from './BorderEditor';
import { readBorder } from './borderModel';
import type { ItemSection } from './ItemSectionList';
import { hasCapability, type ItemPanelProps } from './itemPanelProps';
import { applyPanelOp } from './model';
import { headingAt, PanelSection } from './PanelSection';
import { TableConditionsSection } from './RowConditions';
import { StripeFields } from './StripeFields';
import { StyleNamesPicker } from './StyleNamesPicker';
import { StyleSectionBody } from './StyleSectionBody';
import { type FieldEdit, fieldEditOp } from './schema/fieldEdit';
import { SchemaDisclosure } from './schema/SchemaDisclosure';
import { sectionHelp } from './styleSurfaces';
import { styleTab } from './styleTab';
import { TableBandSections } from './TableBandSections';
import { TableStyleBody } from './TableStyleSection';
import { closedStyle } from './tableClosedSections';
import { controlHelp, helpText } from './tableContentSummaries';
import { styleNamesSummary } from './tableDecorationSummaries';
import { stripeRows, tableFillRow } from './tableKeyRows';

export function TableDecorationSections(props: ItemPanelProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const { controller, path, view, capabilities } = props;
  const root = useRef<HTMLDivElement>(null);
  const styled = hasCapability(capabilities, 'table.style');
  const fill = tableFillRow(t, props);
  const stripes = stripeRows(t, props);
  const {
    rows: { values, context },
    sections,
    rest,
  } = styleTab(i18n, props);
  const onEdit = (edit: FieldEdit) => applyPanelOp(controller, fieldEditOp(path, ['style'], edit));
  // Asked after a click on a row, so the tab is mounted.
  const heading = (index: number) => () => headingAt(root.current as HTMLDivElement, index);

  const look: ItemSection = {
    id: 'table.style',
    title: t('panel.tableSection.style.title'),
    summary: closedStyle({ i18n, read: controller.read, path, capabilities }, fill, stripes),
    // Without `table.style` the section holds only rows that explain themselves; the
    // presets and switches this text is about are not there.
    help: styled
      ? helpText(
          t('panel.tableSection.style.help'),
          hasCapability(capabilities, 'table.header.visuallyHidden')
            ? controlHelp(i18n, 'panel.field.visuallyHidden', 'panel.tableSection.style.helpHidden')
            : '',
        )
      : undefined,
    body: (
      <>
        <StyleSectionBody rows={fill} onEdit={onEdit} fallbackFocus={heading(0)} />
        {styled ? (
          <TableStyleBody context={props} />
        ) : (
          <StripeFields context={props} fallbackFocus={heading(0)} />
        )}
      </>
    ),
  };
  const looks = styled || fill.fields.length + stripes.fields.length > 0 ? [look] : [];
  const styles = sections.map(
    ({ id, titleKey, fields, pictured, summary }, index): ItemSection => ({
      id: id === 'fill' ? 'table.border' : `table.${id}`,
      title: t(titleKey),
      summary,
      // None where no key has an effect, and none on the border: its picture has a `?`
      // of its own (how the pen and the edges work) and the note on what a table does
      // with one width versus per-side widths, in all three places it is in.
      help: fields.some(({ editable }) => editable) ? sectionHelp(t, id, view.type) : undefined,
      body: (
        <StyleSectionBody
          rows={{ fields, values, context }}
          picture={
            pictured ? (
              <BorderEditor
                key={path}
                view={readBorder(controller.read, path)}
                path={path}
                controller={controller}
                capabilities={capabilities}
                isTable
              />
            ) : undefined
          }
          onEdit={onEdit}
          fallbackFocus={heading(looks.length + index)}
        />
      ),
    }),
  );
  return (
    <div ref={root}>
      {[...looks, ...styles].map(({ body, ...section }) => (
        <PanelSection key={section.id} {...section} defaultOpen={section.id === 'table.style'}>
          {body}
        </PanelSection>
      ))}
      <TableBandSections
        context={props}
        heading={(index) => heading(looks.length + styles.length + index)}
      />
      <TableConditionsSection {...props} />
      <PanelSection
        id="table.styleNames"
        title={t('panel.tableSection.styleNames.title')}
        summary={styleNamesSummary(i18n, view.styleNames)}
        help={t('help.styleNames.body')}
      >
        <StyleNamesPicker controller={controller} path={path} styleNames={view.styleNames} />
      </PanelSection>
      <SchemaDisclosure
        fields={rest}
        values={values}
        context={context}
        onEdit={onEdit}
        fallbackFocus={heading(-1)}
      />
    </div>
  );
}
