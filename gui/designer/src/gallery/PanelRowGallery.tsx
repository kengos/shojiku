// The rows of a panel (`PanelRow`) at each width a panel gives them: a short
// label, one that wraps, a key name without spaces, one input, a group, and a
// control below its label. The labels come from the message catalog, so they
// wrap as they do in the panel. Nothing is written back.

import type { ReactNode } from 'react';
import { useI18n } from '../i18n/context';
import { SelectInput } from '../panel/choiceFields';
import { DecorationBoxes } from '../panel/DecorationBoxes';
import { FieldPickerInput } from '../panel/FieldPicker';
import { FormatPickerInput } from '../panel/FormatPicker';
import { TextInput } from '../panel/fields';
import { ColorValue } from '../panel/PanelColorRow';
import type { PickerOption } from '../panel/pickerModel';
import { StepperInput } from '../panel/StepperInput';
import { CheckInput } from '../panel/schema/scalarControls';
import { styleOptionLabel } from '../panel/styleLabels';
import { PanelRow } from '../ui/PanelRow';

/** The width the rows get in the 280px property panel, in a card inside it, and
 * in a 460px dialog. */
const PANELS = [
  { title: 'Property panel', width: 255 },
  { title: 'Card in the property panel', width: 237 },
  { title: 'Dialog', width: 410 },
] as const;

const DATA_KEYS: readonly PickerOption[] = [
  {
    key: 'customer.name',
    label: 'Customer name',
    type: 'string',
    sample: 'Shojiku Inc.',
    enumValues: [],
  },
];

/** The examples keep their values. */
const keep = () => undefined;

function Rows() {
  const { t } = useI18n();
  const fill = t('panel.field.backgroundColor');
  return (
    <>
      <PanelRow label={t('panel.field.fontSize')} kind="input">
        {({ controlId }) => (
          <StepperInput
            id={controlId}
            label={t('panel.field.fontSize')}
            value="10"
            unit="pt"
            canStep
            onCommit={keep}
            onStep={keep}
          />
        )}
      </PanelRow>
      <PanelRow label={t('panel.field.fontWeight')} kind="input">
        {({ controlId }) => (
          <SelectInput
            id={controlId}
            value="bold"
            options={['normal', 'bold']}
            noneLabel={t('panel.field.formatNone')}
            optionLabel={(option) => styleOptionLabel(t, 'fontWeight', option)}
            onCommit={keep}
          />
        )}
      </PanelRow>
      <PanelRow label={t('panel.field.overflowText')} kind="input">
        {({ controlId }) => <TextInput id={controlId} value="+{count}" onCommit={keep} />}
      </PanelRow>
      <PanelRow label="textCombineUprightDigits" kind="input">
        {({ controlId }) => <TextInput id={controlId} value="2" onCommit={keep} />}
      </PanelRow>
      <PanelRow label="autoPageBreak" kind="input">
        {({ controlId }) => <CheckInput id={controlId} checked onToggle={keep} />}
      </PanelRow>
      <PanelRow label={t('panel.field.textDecoration')} kind="group">
        {() => <DecorationBoxes current="underline" onToggle={keep} />}
      </PanelRow>
      <PanelRow label={fill} kind="group">
        {() => <ColorValue label={fill} value="#b91c1c" onCommit={keep} />}
      </PanelRow>
      <PanelRow label={t('panel.field.key')} kind="input" wide>
        {({ controlId }) => (
          <FieldPickerInput
            id={controlId}
            value="customer.name"
            options={DATA_KEYS}
            onCommit={keep}
          />
        )}
      </PanelRow>
      <PanelRow label={t('panel.field.format')} kind="input" wide>
        {({ controlId }) => (
          <FormatPickerInput id={controlId} value="" options={[]} onCommit={keep} />
        )}
      </PanelRow>
    </>
  );
}

function Panel({
  title,
  width,
  children,
}: {
  readonly title: string;
  readonly width: number;
  readonly children: ReactNode;
}) {
  return (
    <figure className="m-0">
      <figcaption className="mb-2 text-sm text-muted">{`${title} (${width}px)`}</figcaption>
      <div
        className="box-content border border-solid border-border bg-chrome p-3"
        style={{ width }}
      >
        {children}
      </div>
    </figure>
  );
}

export function PanelRowGallery() {
  return (
    <section aria-labelledby="panel-rows" className="p-4 pb-0">
      <h2 id="panel-rows" className="m-0 mb-2 text-base font-semibold text-text">
        Panel rows
      </h2>
      <div className="flex flex-wrap items-start gap-6">
        {PANELS.map((panel) => (
          <Panel key={panel.title} {...panel}>
            <Rows />
          </Panel>
        ))}
      </div>
    </section>
  );
}
