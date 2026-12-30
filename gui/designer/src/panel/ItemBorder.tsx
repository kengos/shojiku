// The border editor as it sits in an item's fill-and-border section: under the
// word "Border", over the item's own keys.

import { useI18n } from '../i18n/context';
import { FIELD_LABEL } from '../ui/chrome';
import { BorderEditor } from './BorderEditor';
import { readBorder } from './borderModel';
import { readRadius } from './borderRadius';
import type { ItemPanelProps } from './itemPanelProps';

export function ItemBorder({
  controller,
  path,
  capabilities,
}: Pick<ItemPanelProps, 'controller' | 'path' | 'capabilities'>) {
  const { t } = useI18n();
  return (
    <div className="mb-2">
      <span className={FIELD_LABEL}>{t('panel.field.border')}</span>
      <BorderEditor
        key={path}
        view={readBorder(controller.read, path)}
        radius={readRadius(controller.read, path)}
        path={path}
        controller={controller}
        capabilities={capabilities}
        isTable={false}
      />
    </div>
  );
}
