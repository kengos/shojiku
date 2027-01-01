// The size limits of the placement tab: the least and the greatest width and height
// of an item, rows of the key catalog in a section of their own. The section is
// there while one of them has a row.

import { useI18n } from '../i18n/context';
import { sizeLimitRows } from './boxKeyRows';
import { closedSummary } from './closedSummary';
import { PanelSection } from './PanelSection';
import { SectionKeyRows, type SectionKeyRowsProps } from './SectionKeyRows';
import { keyRowList } from './schema/keyRowList';
import type { KeyTarget } from './schema/keyTarget';

export function SizeLimitsSection({
  target,
  horizontalOnly,
  ...rows
}: Pick<SectionKeyRowsProps, 'controller' | 'capabilities' | 'whenSectionGoes'> & {
  /** The box of the item. */
  readonly target: KeyTarget;
  readonly horizontalOnly: boolean;
  readonly gridStep: number;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const choice = sizeLimitRows(target, horizontalOnly);
  const list = keyRowList(t, rows.controller.read, rows.capabilities, choice);
  if (list === undefined || list.fields.length === 0) {
    return null;
  }
  return (
    <PanelSection
      id="item.sizeLimits"
      title={t('panel.box.limits.title')}
      summary={closedSummary(i18n, [list], [], t('panel.tableSection.none'))}
      help={t('panel.box.limits.help')}
    >
      <SectionKeyRows {...choice} {...rows} />
    </PanelSection>
  );
}
