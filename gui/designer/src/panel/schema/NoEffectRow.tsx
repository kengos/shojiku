// A key in the document that does nothing where it is written: its value as
// written, a line that says so, and the button that removes it. The value is
// not a field, since changing it would change nothing on the page.

import type { ReactNode } from 'react';
import { useI18n } from '../../i18n/context';
import { PanelRow } from '../../ui/PanelRow';
import { scalarText } from './fieldEdit';

export function NoEffectRow({
  label,
  value,
  action,
}: {
  readonly label: string;
  readonly value: unknown;
  /** The button that removes the value. */
  readonly action: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <PanelRow
      label={label}
      kind="group"
      action={action}
      note={<p className="m-0 text-xs text-muted">{t('panel.schema.readOnly.noEffect')}</p>}
    >
      {() => (
        <span className="break-words text-sm text-text">
          {scalarText(value) ?? t('panel.schema.readOnly.value')}
        </span>
      )}
    </PanelRow>
  );
}
