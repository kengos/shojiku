// The sections of the two bands every table has: its header row and its body rows.
// The caller gates them on `table.style`.

import { useI18n } from '../i18n/context';
import { PanelSection } from './PanelSection';
import { TableBandBody } from './TableBandBody';
import { bodyValignOffered } from './TableBandFields';
import type { TableStyleContext } from './TableStyleSection';
import { bandSummary } from './tableDecorationSummaries';
import { bandStyleNames, readTableStyle } from './tableStyleModel';

export function TableBandSections({ context }: { readonly context: TableStyleContext }) {
  const i18n = useI18n();
  const { t } = i18n;
  const raw = context.controller.read(context.path);
  const { header, row } = readTableStyle(raw);
  return (
    <>
      <PanelSection
        id="table.headerBand"
        title={t('panel.tableSection.headerBand.title')}
        summary={bandSummary(i18n, header, bandStyleNames(raw, 'header'), true)}
        help={t('panel.tableSection.headerBand.help')}
      >
        <TableBandBody context={context} band="header" />
      </PanelSection>
      <PanelSection
        id="table.bodyBand"
        title={t('panel.tableSection.bodyBand.title')}
        summary={bandSummary(
          i18n,
          row,
          bandStyleNames(raw, 'row'),
          bodyValignOffered(context.capabilities),
        )}
        // The section it points at is named by ITS title key, so the two
        // cannot drift apart.
        help={t('panel.tableSection.bodyBand.help', {
          section: t('panel.tableSection.style.title'),
        })}
      >
        <TableBandBody context={context} band="row" />
      </PanelSection>
    </>
  );
}
