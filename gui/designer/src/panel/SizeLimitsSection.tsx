// The size limits of the placement tab: the least and the greatest width and height
// of an item, rows of the key catalog in a section of their own. The section is
// there while one of them has a row.

import { useI18n } from '../i18n/context';
import { sizeLimitRows } from './boxKeyRows';
import { settingsSummary } from './closedSummary';
import { PanelSection } from './PanelSection';
import { SectionKeyRows, type SectionKeyRowsProps } from './SectionKeyRows';
import { keyRowList } from './schema/keyRowList';

export function SizeLimitsSection({
  path,
  horizontalOnly,
  ...rows
}: Pick<SectionKeyRowsProps, 'controller' | 'capabilities' | 'whenSectionGoes'> & {
  readonly path: string;
  readonly horizontalOnly: boolean;
  readonly gridStep: number;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const choice = sizeLimitRows(path, horizontalOnly);
  const list = keyRowList(t, rows.controller.read, rows.capabilities, choice);
  if (list === undefined || list.fields.length === 0) {
    return null;
  }
  return (
    <PanelSection
      id="item.sizeLimits"
      title={t('panel.box.limits.title')}
      summary={settingsSummary(i18n, list)}
      help={t('panel.box.limits.help')}
    >
      <SectionKeyRows {...choice} {...rows} />
    </PanelSection>
  );
}
