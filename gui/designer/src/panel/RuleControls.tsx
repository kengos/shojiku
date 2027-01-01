// ONE row-condition rule's view — what the 「条件付きの書式」 section shows in place
// of its list while a rule is open, the Google Sheets conditional-format sidebar
// shape: a way back to the list, the rule's sentence, what it matches (field +
// value), the format presets, the format controls, its named styles behind
// the 「名前付きスタイル」 disclosure, and 「完了」. Every edit applies at once — the canvas previews it
// live — so 「完了」 and the back button both just return to the list; there is
// nothing to commit or cancel.
//
// The format controls are the rows every other style of a table has (`TablePartFields`):
// a rule is one more layer over the body rows, so a row shows what the matching rows
// come to, and where that is from. On an engine that takes no style of a table, a rule
// has the rows of what the file sets, and neither the presets nor the named styles.

import { useRef } from 'react';
import { useI18n } from '../i18n/context';
import { BTN_SM } from '../ui/chrome';
import { AdvancedStyles, namesAt } from './AdvancedStyles';
import { FieldPicker } from './FieldPicker';
import type { PickerOption } from './pickerModel';
import { RulePresetGallery } from './RulePresetGallery';
import { type RowConditionRow, valueFormFor } from './rowConditionsModel';
import { matchRulePreset, rulePresetOps } from './rulePresets';
import { ruleSummary } from './ruleSummary';
import { takesStyle } from './schema/styleRowList';
import type { StyleRowsProps } from './schema/styleRows';
import { TablePartFields } from './TablePartFields';
import { ValueControl } from './ValueControl';

export interface RuleControlsProps {
  /** What the rows of the rule's style are made from: the rule's entry
   * (`…row.conditionalStyles[n]`), and the host. */
  readonly context: StyleRowsProps;
  readonly rule: RowConditionRow;
  /** The raw rule entry — the presets and the named-style list read its wire. */
  readonly entry: unknown;
  readonly options: readonly PickerOption[];
  /** The option the rule's field resolves to (undefined = an unknown key). */
  readonly picked: PickerOption | undefined;
  /** The values the sample data carries for the picked field. */
  readonly samples: readonly string[];
  readonly onKeyChange: (key: string) => void;
  readonly onEqualsChange: (value: string | null, fieldType: string) => void;
  /** Back to the rule list. */
  readonly onClose: () => void;
}

export function RuleControls(props: RuleControlsProps) {
  const { t } = useI18n();
  const { context, rule, entry, picked, onClose } = props;
  const { controller, path, capabilities } = context;
  const styled = takesStyle({ kind: 'tableStyle', place: 'rule' }, capabilities);
  const back = useRef<HTMLButtonElement>(null);
  const form = valueFormFor(picked?.type ?? '', picked?.enumValues ?? []);
  return (
    <div className="flex flex-col gap-2">
      <button ref={back} type="button" className={`${BTN_SM} self-start`} onClick={onClose}>
        {t('panel.rowConditions.back')}
      </button>
      <p className="m-0 font-semibold text-sm text-text">{ruleSummary(t, rule, picked)}</p>
      <FieldPicker
        label={t('panel.rowConditions.field')}
        value={rule.key}
        options={props.options}
        onCommit={props.onKeyChange}
      />
      <ValueControl
        form={form}
        rule={rule}
        options={picked?.enumValues ?? []}
        samples={props.samples}
        onChange={(value) => props.onEqualsChange(value, picked?.type ?? '')}
      />
      {styled ? (
        <RulePresetGallery
          active={matchRulePreset(entry)}
          onPick={(id) => controller.applyAll(rulePresetOps(path, entry, id))}
        />
      ) : null}
      <div>
        <TablePartFields context={context} fallbackFocus={() => back.current} />
        {styled ? (
          <AdvancedStyles
            controller={controller}
            path={path}
            lists={[{ keys: ['styleNames'], names: namesAt(entry, ['styleNames']) }]}
          />
        ) : null}
      </div>
      <button type="button" className={`${BTN_SM} self-end`} onClick={onClose}>
        {t('panel.rowConditions.done')}
      </button>
    </div>
  );
}
