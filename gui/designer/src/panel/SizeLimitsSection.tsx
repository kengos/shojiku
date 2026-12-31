// The size limits of the placement tab: the least and the greatest width and height
// of an item, in a section of their own behind the engine's own capability key.

import { isRelativeLength } from '../canvas/lengths';
import type { EditorController } from '../editor/useEditor';
import { useI18n } from '../i18n/context';
import { edgeSteppable } from './edgeModel';
import { hasCapability } from './itemPanelProps';
import { applyPanelOp } from './model';
import { PanelSection } from './PanelSection';
import { StepperField } from './StepperField';
import { readSizeLimits, sizeLimitKeys, sizeLimitOp, sizeLimitStepOp } from './sizeLimits';
import { joinParts, lengthText } from './tableContentSummaries';

export function SizeLimitsSection({
  controller,
  path,
  capabilities,
  horizontalOnly,
  gridStep: step,
}: {
  readonly controller: EditorController;
  readonly path: string;
  readonly capabilities: readonly string[] | undefined;
  readonly horizontalOnly: boolean;
  readonly gridStep: number;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const limits = readSizeLimits(controller.read(path));
  const limitKeys = sizeLimitKeys(horizontalOnly);
  const limitSummary = joinParts(
    i18n,
    limitKeys.map((key) =>
      limits[key] === '' ? '' : `${t(`panel.box.${key}`)} ${lengthText(limits[key])}`,
    ),
  );
  return hasCapability(capabilities, 'box.minmax') ? (
    <PanelSection
      id="item.sizeLimits"
      title={t('panel.box.limits.title')}
      summary={limitSummary === '' ? t('panel.tableSection.none') : limitSummary}
      help={t('panel.box.limits.help')}
    >
      <div className="grid grid-cols-2 gap-2">
        {limitKeys.map((key) => (
          <StepperField
            key={key}
            label={t(`panel.box.${key}`)}
            value={limits[key]}
            unit="pt"
            unitHint={t('stepper.unitHint')}
            canStep={edgeSteppable(limits[key])}
            stepHint={isRelativeLength(limits[key]) ? t('stepper.relativeUnit') : undefined}
            onCommit={(entry) =>
              applyPanelOp(controller, sizeLimitOp(path, key, limits[key], entry))
            }
            onStep={(dir) =>
              applyPanelOp(controller, sizeLimitStepOp(path, key, limits[key], dir, step))
            }
          />
        ))}
      </div>
    </PanelSection>
  ) : null;
}
