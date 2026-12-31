// Two of the table's content-tab section bodies — 「Rows and cells」 (how tall
// the body and header rows are, the cell padding) and 「Blanks」 (what an
// empty array draws, whether empty cells merge) — plus the context
// every table-settings body takes. The page switches are `TablePageFields`, the
// header groups `TableGroupList`; `TableContentSections` wraps each body in its
// collapsible section. Thin over the pure `tableSettingsModel` (read) and
// `tableSettingsOps` (write); every control is ONE edit, i.e. one undo step, and
// a control the engine would reject the key for is absent rather than disabled.

import { enumValues, type Op } from '@shojiku/designer-core';
import { useRef } from 'react';
import type { EditorController } from '../editor/useEditor';
import { choiceLabel } from '../i18n/choiceLabel';
import { useI18n } from '../i18n/context';
import { Field } from './fields';
import { hasCapability } from './itemPanelProps';
import { applyPanelOp } from './model';
import { StepperField } from './StepperField';
import { KeyRows } from './schema/KeyRows';
import { firstControl } from './schema/rowFocus';
import { TableRowHeights } from './TableRowHeights';
import { defaultCellPadding, readTableSettings } from './tableSettingsModel';
import {
  canStepCellPadding,
  cellPaddingOp,
  cellPaddingStepOp,
  emptyBehaviorOp,
  flagToggleOp,
} from './tableSettingsOps';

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
  const { t } = useI18n();
  const { path, controller, capabilities } = context;
  const view = readTableSettings(controller.read(path));
  const body = useRef<HTMLDivElement>(null);
  return (
    <div ref={body}>
      {hasCapability(capabilities, 'table.row.height') ? (
        <TableRowHeights context={context} view={view} />
      ) : null}
      <StepperField
        label={t('panel.tableSettings.cellPadding')}
        value={view.cellPadding}
        unit="pt"
        placeholder={String(defaultCellPadding())}
        inputMode="decimal"
        canStep={canStepCellPadding(view.cellPadding)}
        onCommit={(raw) => applyPanelOp(controller, cellPaddingOp(path, view.cellPadding, raw))}
        onStep={(dir) => applyPanelOp(controller, cellPaddingStepOp(path, view.cellPadding, dir))}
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
 * empty cells merge (behind `table.mergeEmptyCells`). */
export function TableEmptyBody({ context }: { readonly context: TableSettingsContext }) {
  const { t } = useI18n();
  const { path, controller, capabilities } = context;
  const view = readTableSettings(controller.read(path));
  const dispatch = (op: Op | null) => applyPanelOp(controller, op);
  return (
    <>
      <Field label={t('panel.tableSettings.empty')}>
        <select
          className="w-full rounded-md border border-border bg-surface px-2 py-1.5 text-text"
          value={view.emptyBehavior}
          onChange={(event) =>
            dispatch(emptyBehaviorOp(path, view.emptyBehavior, event.currentTarget.value))
          }
        >
          {enumValues('EmptyBehavior').map((value) => (
            <option key={value} value={value}>
              {choiceLabel(t, 'panel.tableSettings.empty', value)}
            </option>
          ))}
        </select>
      </Field>
      {hasCapability(capabilities, 'table.mergeEmptyCells') ? (
        <label className="mb-2 flex items-center gap-1.5 text-sm text-text">
          <input
            type="checkbox"
            checked={view.mergeEmptyCells}
            onChange={() => dispatch(flagToggleOp(path, 'mergeEmptyCells', view.mergeEmptyCells))}
          />
          {t('panel.tableSettings.mergeEmptyCells')}
        </label>
      ) : null}
    </>
  );
}
