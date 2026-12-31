// The content tab of the item types that draw one element for each row of a list:
// the `repeat` grid, the `repeat_flow` cards and a `list`. It gives
// `IterableSourceSection` what the type has beside its data source: the frame of
// one element to open, the gap between the cards, and a list's declarations
// under it.

import { CardGapField } from './CardGapField';
import { frameOf } from './frameModel';
import { IterableSourceSection } from './IterableSourceSection';
import type { ItemPanelProps } from './itemPanelProps';
import { ListBindings } from './ListBindings';

export function IterableContent(props: ItemPanelProps) {
  const { controller, path, view, capabilities } = props;
  const isList = view.type === 'list';
  // The grid's `cell:` and the cards' `item:` are frames with a form of their
  // own; a `list` has none, and `frameOf` knows it.
  const framePath = `${path}.${view.type === 'repeat' ? 'cell' : 'item'}`;
  const frame = frameOf(controller.read, framePath);
  return (
    <>
      <IterableSourceSection
        controller={controller}
        path={path}
        dataKey={view.dataKey}
        dataScope={view.dataScope}
        entryText={isList ? view.text : null}
        groups={props.paletteGroups}
        capabilities={capabilities}
        frame={frame === null ? null : { path: framePath, kind: frame.kind }}
        onSelectPath={props.onSelectPath}
        footer={
          view.type === 'repeat_flow' ? <CardGapField controller={controller} path={path} /> : null
        }
      />
      {/* A list's catalog keys the section does not edit sit under it. Keyed by
          path: an open form or confirm belongs to one list. */}
      {isList ? <ListBindings key={path} {...props} /> : null}
    </>
  );
}
