// 「差し込みの設定」 under a list's data-source section: the `bindings:`
// declarations its entry text reads (`BindingsDisclosure`), where the engine has
// them, with the fields of a declaration the engine can read.

import { surfaceFields } from '@shojiku/designer-core';
import { record } from '../wire/record';
import { BindingsDisclosure } from './BindingsDisclosure';
import { entryFields } from './bindingsModel';
import type { ItemPanelProps } from './itemPanelProps';
import { COMPOSITES } from './schema/composites';
import { valueAt } from './schema/fieldEdit';
import { capableFields } from './schema/listedFields';

const BINDINGS = surfaceFields({ kind: 'item', type: 'list' }, COMPOSITES).filter(
  (field) => field.key === 'bindings',
);

export function ListBindings(props: ItemPanelProps) {
  const { controller, path, view, capabilities } = props;
  return capableFields(BINDINGS, capabilities).map((field) => (
    <BindingsDisclosure
      key={field.key}
      props={props}
      fields={capableFields(entryFields(field), capabilities)}
      bindings={valueAt(record(controller.read(path)) ?? {}, field.key)}
      text={view.text}
    />
  ));
}
