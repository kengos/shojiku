// A select over one style key of an item: the item's own value, and an unset row
// that names the value the item renders with, with the place that value comes
// from under the select. The unset row removes the key.

import type { DefaultsSection } from '../hooks/useDocViews';
import { useI18n } from '../i18n/context';
import type { EffectiveValue } from '../toolbar/effective';
import { SelectField, withAuthored } from './choiceFields';
import { styleOptionLabel, unsetLabel } from './styleLabels';
import { UnsetField } from './UnsetField';
import { valueInEffect } from './valueInEffect';

export interface StyleSelectProps {
  readonly styleKey: string;
  readonly effective: EffectiveValue;
  /** The value the engine starts the key at (`engineDefault`); `''` for none. */
  readonly initial: string;
  readonly options: readonly string[];
  /** The words for a value in the list, where they say more than those of the
   * style key;
   * `unsetRow` is the unset row's text. */
  readonly optionLabel?: (option: string, unsetRow: string) => string;
  readonly onCommit: (value: string) => void;
  readonly onSource: ((section: DefaultsSection) => void) | undefined;
}

export function StyleSelect({
  styleKey,
  effective,
  initial,
  options,
  optionLabel,
  onCommit,
  onSource,
}: StyleSelectProps) {
  const { t } = useI18n();
  const { value, source } = valueInEffect(effective, initial);
  const unsetRow = unsetLabel(t, styleKey, value === '' ? undefined : value);
  return (
    <UnsetField own={effective.own} source={source} onSource={onSource}>
      {(describedBy) => (
        <SelectField
          label={t(`panel.field.${styleKey}`)}
          describedBy={describedBy}
          value={effective.own}
          options={withAuthored(options, effective.own)}
          noneLabel={unsetRow}
          optionLabel={(option) =>
            optionLabel === undefined
              ? styleOptionLabel(t, styleKey, option)
              : optionLabel(option, unsetRow)
          }
          onCommit={onCommit}
        />
      )}
    </UnsetField>
  );
}
