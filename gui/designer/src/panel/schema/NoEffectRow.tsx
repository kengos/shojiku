// A key in the document that does nothing where it is written, or not what its
// row would edit there: its value as written (a switch as on or off), a line
// that says so, and the button that removes it. The value is not a field.

import type { ReactNode } from 'react';
import { useI18n } from '../../i18n/context';
import { PanelRow } from '../../ui/PanelRow';

export function NoEffectRow({
  label,
  value,
  line,
  action,
}: {
  readonly label: string;
  /** `null`: the value cannot be shown. */
  readonly value: string | boolean | null;
  /** The line; that the setting has no effect here without it. */
  readonly line?: string;
  /** The button that removes the value. */
  readonly action: ReactNode;
}) {
  const { t } = useI18n();
  const words =
    typeof value === 'boolean' ? t(value ? 'panel.schema.on' : 'panel.schema.off') : value;
  return (
    <PanelRow
      label={label}
      kind="group"
      action={action}
      note={<p className="m-0 text-xs text-muted">{line ?? t('panel.schema.readOnly.noEffect')}</p>}
    >
      {() => (
        <span className="break-words text-sm text-text">
          {words ?? t('panel.schema.readOnly.value')}
        </span>
      )}
    </PanelRow>
  );
}
