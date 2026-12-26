// What is said under an unset field: the value as a description, for a control
// that shows it only as a placeholder, which not every screen reader reads, and
// the source line. Each is a paragraph, so the two are read apart.

import type { DefaultsSection } from '../../hooks/useDocViews';
import { useI18n } from '../../i18n/context';
import { SourceLine } from '../SourceLine';
import type { UnsetValue } from './unsetValue';

export function UnsetNote({
  unset: { placeholder, source, unread },
  onSource,
}: {
  readonly unset: UnsetValue;
  readonly onSource: ((section: DefaultsSection) => void) | undefined;
}) {
  const { t } = useI18n();
  return (
    // `relative` keeps the hidden paragraph inside the row it belongs to.
    <div className="relative">
      {placeholder === undefined ? null : (
        <p className="sr-only">{t('panel.schema.unsetValue', { value: placeholder })}</p>
      )}
      {source === null ? null : <SourceLine source={source} unread={unread} onOpen={onSource} />}
    </div>
  );
}
