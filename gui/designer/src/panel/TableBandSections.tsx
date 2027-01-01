// The sections of the two kinds of row every table has: its header row and its body rows.
// Each is there where it has a row: on an engine that takes no style of a table, only
// while the document has one.

import { useI18n } from '../i18n/context';
import { PanelSection } from './PanelSection';
import type { FallbackFocus } from './schema/rowFocus';
import { styleRows } from './schema/styleRows';
import { TableBandBody } from './TableBandBody';
import type { TableStyleContext } from './TableStyleSection';
import { closedBand } from './tableClosedSections';

export function TableBandSections({
  context,
  heading,
}: {
  readonly context: TableStyleContext;
  /** The heading at a place counted from the first of these sections, for the focus to
   * go to when one of them goes. */
  readonly heading: (index: number) => FallbackFocus;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const { path, controller, capabilities } = context;
  const table = { i18n, read: controller.read, path, capabilities };
  const bands = [
    {
      id: 'table.headerBand',
      band: 'header',
      title: t('panel.tableSection.headerBand.title'),
      help: t('panel.tableSection.headerBand.help'),
    },
    {
      id: 'table.bodyBand',
      band: 'row',
      title: t('panel.tableSection.bodyBand.title'),
      // The sections it points at are named by THEIR title keys, so they cannot
      // drift apart.
      help: t('panel.tableSection.bodyBand.help', {
        section: t('panel.tableSection.style.title'),
        conditions: t('panel.tableSection.conditions.title'),
      }),
    },
  ] as const;
  return bands
    .map((one) => ({ ...one, rows: styleRows(t, context, { part: one.band }) }))
    .filter(({ rows }) => rows.fields.length > 0)
    .map(({ id, band, title, help, rows }, index) => (
      <PanelSection
        key={id}
        id={id}
        title={title}
        summary={closedBand(table, band, rows)}
        help={rows.fields.some(({ editable }) => editable) ? help : undefined}
      >
        <TableBandBody context={context} band={band} fallbackFocus={heading(index)} />
      </PanelSection>
    ));
}
