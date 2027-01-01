// 「差し込みの設定」 under a list's data-source section: the `bindings:`
// declarations its entry text reads (`BindingsDisclosure`), where the engine has
// them, with the fields of a declaration the engine can read.

import { surfaceFields } from '@shojiku/designer-core';
import { BindingsDisclosure } from './BindingsDisclosure';
import { entryFields } from './bindingsModel';
import type { ItemPanelProps } from './itemPanelProps';
import { capableFields } from './schema/capableFields';
import { COMPOSITES } from './schema/composites';
import { type FieldValues, valueAt } from './schema/fieldEdit';

const BINDINGS = surfaceFields({ kind: 'item', type: 'list' }, COMPOSITES).filter(
  (field) => field.key === 'bindings',
);

export function ListBindings(props: ItemPanelProps) {
  const { controller, path, view, capabilities } = props;
  // The panel draws only for a path that reads as an item map (`readItemView`).
  const item = controller.read(path) as FieldValues;
  return capableFields(BINDINGS, capabilities).map((field) => (
    <BindingsDisclosure
      key={field.key}
      props={props}
      fields={capableFields(entryFields(field), capabilities)}
      bindings={valueAt(item, field.key)}
      text={view.text}
    />
  ));
}
