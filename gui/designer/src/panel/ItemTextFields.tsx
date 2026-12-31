// The text section's body on a character grid: the typography rows of the keys
// its cells honour (`charGridTextKeys`), then the text colour. Its alignment is
// named for the direction its lines run (`charGridText`).

import { useI18n } from '../i18n/context';
import type { CascadeContext } from '../toolbar/cascade';
import { charGridVertical } from './charGridText';
import type { ItemPanelProps } from './itemPanelProps';
import { PanelColorField } from './StyleTabFields';
import { styleOptionLabel, verticalOptionLabel } from './styleLabels';
import { charGridTextKeys } from './styleSurfaces';
import { TypographyFields } from './TypographyFields';

export function ItemTextFields({
  props,
  ctx,
}: {
  readonly props: ItemPanelProps;
  readonly ctx: CascadeContext;
}) {
  const { t } = useI18n();
  const { controller, path, view, capabilities, onNavigateDefaults: onNavigate } = props;
  const vertical = charGridVertical(controller.read, path);
  return (
    <>
      <TypographyFields
        controller={controller}
        path={path}
        type={view.type}
        fontFamilies={props.fontFamilies}
        ctx={ctx}
        onNavigate={onNavigate}
        only={charGridTextKeys(capabilities)}
        wording={vertical ? verticalOptionLabel : styleOptionLabel}
      />
      <PanelColorField
        label={t('panel.field.color')}
        styleKey="color"
        type={view.type}
        ctx={ctx}
        path={path}
        controller={controller}
        onNavigate={onNavigate}
      />
    </>
  );
}
