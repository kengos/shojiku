// Two of the table's content-tab section bodies — 「Rows and cells」 (how tall
// the body and header rows are, the cell padding) and 「Blanks」 (what an
// empty array draws, whether empty cells merge) — plus the context
// every table-settings body takes. The page switches are `TablePageFields`, the
// header groups `TableGroupList`; `TableContentSections` wraps each body in its
// collapsible section. The heights are fields made for them (`TableRowHeights`);
// every other key is a row drawn from the key catalog (`schema/KeyRows`). Every
// control is ONE edit, i.e. one undo step.

import { useRef } from 'react';
import type { EditorController } from '../editor/useEditor';
import { hasCapability } from './itemPanelProps';
import { SectionKeyRows } from './SectionKeyRows';
import { KeyRows } from './schema/KeyRows';
import { firstControl } from './schema/rowFocus';
import { TableRowHeights } from './TableRowHeights';
import { readTableSettings } from './tableSettingsModel';

/** Everything the section needs, and nothing about where it is hosted. */
export interface TableSettingsContext {
  /** The table item's structural path. */
  readonly path: string;
  readonly controller: EditorController;
  readonly capabilities: readonly string[] | undefined;
  /** Move the selection — the header group a new-group click creates. */
  readonly onSelectPath?: (path: string) => void;
}

/** The parts of a table whose further keys go under its row heights, each with the
 * title that tells its settings from the other's. */
const PARTS = [
  {
    part: 'row',
    shape: 'RowSpec',
    titleKeys: { plain: 'panel.schema.more.row', set: 'panel.schema.moreSet.row' },
  },
  {
    part: 'header',
    shape: 'TableHeaderSpec',
    titleKeys: { plain: 'panel.schema.more.header', set: 'panel.schema.moreSet.header' },
  },
] as const;

/** The 「Rows and cells」 section's body: the row heights (behind
 * `table.row.height`), the cell padding, then the keys of the body rows and of
 * the header row that nothing else edits. */
export function TableRowsBody({ context }: { readonly context: TableSettingsContext }) {
  const { path, controller, capabilities } = context;
  const view = readTableSettings(controller.read(path));
  const body = useRef<HTMLDivElement>(null);
  return (
    <div ref={body}>
      {hasCapability(capabilities, 'table.row.height') ? (
        <TableRowHeights context={context} view={view} />
      ) : null}
      <SectionKeyRows
        target={{ surface: { kind: 'item', type: 'table' }, path, base: [] }}
        section="rows"
        controller={controller}
        capabilities={capabilities}
      />
      {PARTS.map(({ part, shape, titleKeys }) => (
        <KeyRows
          key={part}
          target={{ surface: { kind: 'shape', shape }, path, base: [part] }}
          controller={controller}
          capabilities={capabilities}
          titleKeys={titleKeys}
          // Asked after a click on a row, so the section is mounted.
          fallbackFocus={() => firstControl(body.current as HTMLDivElement)}
        />
      ))}
    </div>
  );
}

/** The 「Blanks」 section's body: what an empty array draws, and whether
 * empty cells merge. */
export function TableEmptyBody({ context }: { readonly context: TableSettingsContext }) {
  return (
    <SectionKeyRows
      target={{ surface: { kind: 'item', type: 'table' }, path: context.path, base: [] }}
      section="empty"
      controller={context.controller}
      capabilities={context.capabilities}
    />
  );
}
