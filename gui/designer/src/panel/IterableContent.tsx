// The content tab of the item types that draw one element for each row of a list:
// the `repeat` grid, the `repeat_flow` cards and a `list`. It gives
// `IterableSourceSection` what the type has beside its data source: the frame of
// one element to open, the type's rows from the key catalog, and a list's
// declarations under it.

import { useRef } from 'react';
import { frameOf } from './frameModel';
import { IterableSourceSection } from './IterableSourceSection';
import type { ItemPanelProps } from './itemPanelProps';
import { ListBindings } from './ListBindings';
import { KeyRows } from './schema/KeyRows';
import { firstControl } from './schema/rowFocus';

export function IterableContent(props: ItemPanelProps) {
  const { controller, path, view, capabilities } = props;
  const tab = useRef<HTMLDivElement>(null);
  const isList = view.type === 'list';
  // The grid's `cell:` and the cards' `item:` are frames with a form of their
  // own; a `list` has none, and `frameOf` knows it.
  const framePath = `${path}.${view.type === 'repeat' ? 'cell' : 'item'}`;
  const frame = frameOf(controller.read, framePath);
  return (
    <div ref={tab}>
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
          <KeyRows
            target={{ surface: { kind: 'item', type: view.type }, path, base: [] }}
            section="content"
            controller={controller}
            capabilities={capabilities}
            // Asked after a click on a row, so the tab is mounted.
            fallbackFocus={() => firstControl(tab.current as HTMLElement)}
          />
        }
      />
      {/* A list's catalog keys the section does not edit sit under it. Keyed by
          path: an open form or confirm belongs to one list. */}
      {isList ? <ListBindings key={path} {...props} /> : null}
    </div>
  );
}
