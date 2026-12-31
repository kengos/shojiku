// The fill-and-border section's body on a type whose keys are not drawn from the
// key catalog yet: the fill swatch and the border editor. A `char_grid` takes the
// fill alone: its `borderWidth` is the grid ruling, edited on the placement tab.

import { useI18n } from '../i18n/context';
import type { CascadeContext } from '../toolbar/cascade';
import { hasBorderBox } from './borderTypes';
import { ItemBorder } from './ItemBorder';
import { hasCapability, type ItemPanelProps } from './itemPanelProps';
import { PanelColorField } from './StyleTabFields';

/** Whether the type gets a fill-and-border section at all against this engine. */
export function hasFillBorder(type: string, capabilities: readonly string[] | undefined): boolean {
  const fill = hasCapability(capabilities, 'style.backgroundColor');
  if (type === 'char_grid') {
    return fill;
  }
  return hasBorderBox(type) && (fill || hasCapability(capabilities, 'style.border'));
}

export function FillBorderFields({
  props,
  ctx,
}: {
  readonly props: ItemPanelProps;
  readonly ctx: CascadeContext;
}) {
  const { t } = useI18n();
  const { controller, path, view, capabilities } = props;
  const border = hasBorderBox(view.type) && hasCapability(capabilities, 'style.border');
  return (
    <>
      {hasCapability(capabilities, 'style.backgroundColor') ? (
        <PanelColorField
          label={t('panel.field.backgroundColor')}
          styleKey="backgroundColor"
          type={view.type}
          ctx={ctx}
          path={path}
          controller={controller}
          onNavigate={props.onNavigateDefaults}
        />
      ) : null}
      {border ? (
        <ItemBorder controller={controller} path={path} capabilities={capabilities} />
      ) : null}
    </>
  );
}
