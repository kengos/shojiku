// A key in the document that does nothing where it is written: its value as
// written, a line that says so, and the button that removes it. The value is
// not a field, since changing it would change nothing on the page.

import type { ReactNode } from 'react';
import { useI18n } from '../../i18n/context';
import { PanelRow } from '../../ui/PanelRow';

export function NoEffectRow({
  label,
  text,
  action,
}: {
  readonly label: string;
  /** `null`: the value cannot be shown. */
  readonly text: string | null;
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
          {text ?? t('panel.schema.readOnly.value')}
        </span>
      )}
    </PanelRow>
  );
}
