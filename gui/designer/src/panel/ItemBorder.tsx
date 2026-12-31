// The border editor as it sits in an item's fill-and-border section and in the
// panel of a frame: under the word "Border", over the own keys of the node at
// `path`. A host that edits the corners in a row of its own says so with
// `corners={false}`.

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
  corners = true,
}: Pick<ItemPanelProps, 'controller' | 'path' | 'capabilities'> & { readonly corners?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="mb-2">
      <span className={FIELD_LABEL}>{t('panel.field.border')}</span>
      <BorderEditor
        key={path}
        view={readBorder(controller.read, path)}
        radius={corners ? readRadius(controller.read, path) : undefined}
        path={path}
        controller={controller}
        capabilities={capabilities}
        isTable={false}
      />
    </div>
  );
}
