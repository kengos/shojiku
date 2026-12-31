// The table's row heights: the body rows' auto⇄fixed mode with the one height
// field that mode uses, and the header row's own height. `TableRowsBody`
// (`TableSettingsSection.tsx`) mounts it behind `table.row.height`. That gate
// is deliberately coarse: the key names only the FIXED heights, but
// `row.minHeight` and `header.height` arrived in the same engine release, so no
// engine declares `table` without it and splitting the gate would buy nothing.
//
// The mode IS the presence of `row.height`: the engine lets a fixed height win
// over the auto rows' floor. A `row.minHeight` in the document then still holds
// up a header row whose height is auto, so it is shown under the fixed height,
// to be seen and removed.

import { useRef } from 'react';
import { isRelativeLength } from '../canvas/lengths';
import type { EditorController } from '../editor/useEditor';
import { useI18n } from '../i18n/context';
import { Segmented } from '../ui/Segmented';
import { MinHeightOfFixedRows } from './MinHeightOfFixedRows';
import { applyPanelOp } from './model';
import { StepperField } from './StepperField';
import { firstControl } from './schema/rowFocus';
import {
  defaultRowMinHeight,
  headerHeightBase,
  type TableSettingsView,
} from './tableSettingsModel';
import {
  type HeightFloor,
  type HeightKeys,
  rowLengthOp,
  rowLengthStepOp,
  rowModeOps,
} from './tableSettingsOps';

interface HeightContext {
  readonly path: string;
  readonly controller: EditorController;
  readonly capabilities: readonly string[] | undefined;
}

/** One height field: the entry and its ▲▼ share one key and one floor. An
 * authored `%`/`em` value stays on screen verbatim with the ▲▼ disabled and
 * saying why; nothing rewrites it until the reader types a new value. */
function HeightField({
  label,
  ...props
}: {
  /** Catalog text — it names the ▲▼ buttons too (`stepper.increment`). */
  readonly label: string;
  readonly value: string;
  readonly keys: HeightKeys;
  /** What an empty field steps from. */
  readonly base: number;
  readonly floor: HeightFloor;
  readonly placeholder?: string;
  readonly context: HeightContext;
}) {
  const { t } = useI18n();
  const { path, controller } = props.context;
  const relative = isRelativeLength(props.value);
  const stepped = (dir: 1 | -1) =>
    rowLengthStepOp(path, props.keys, props.value, props.base, dir, props.floor);
  return (
    <StepperField
      label={label}
      value={props.value}
      unit="pt"
      unitHint={t('stepper.unitHint')}
      placeholder={props.placeholder}
      canStep={(dir) => stepped(dir) !== null}
      // Not the shared `stepper.relativeUnit`, which tells the reader to type
      // the value instead — this field refuses a typed percent too.
      stepHint={relative ? t('panel.tableSettings.relativeHeight') : undefined}
      onCommit={(raw) => applyPanelOp(controller, rowLengthOp(path, props.keys, raw, props.floor))}
      onStep={(dir) => applyPanelOp(controller, stepped(dir))}
    />
  );
}

/** Apply a mode pick as ONE step. A re-pick of the mode on screen authors
 * nothing — which a native radio never sends anyway, so this is exported to be
 * pinned below the UI rather than left as a guard no click can reach. */
export function applyRowMode(
  controller: Pick<EditorController, 'applyAll'>,
  path: string,
  view: TableSettingsView,
  mode: string,
): void {
  const ops = rowModeOps(path, view, mode === 'fixed' ? 'fixed' : 'auto');
  if (ops !== null) {
    controller.applyAll(ops);
  }
}

export function TableRowHeights({
  context,
  view,
}: {
  readonly context: HeightContext;
  readonly view: TableSettingsView;
}) {
  const { t } = useI18n();
  const { path, controller, capabilities } = context;
  const unsetFloor = defaultRowMinHeight();
  const header = useRef<HTMLDivElement>(null);
  return (
    <>
      <p className="mb-1 text-sm text-muted">{t('panel.tableSettings.rowHeight')}</p>
      <Segmented
        ariaLabel={t('panel.tableSettings.rowHeight')}
        value={view.rowMode}
        options={[
          { value: 'auto', label: t('panel.tableSettings.rowAuto') },
          { value: 'fixed', label: t('panel.tableSettings.rowFixed') },
        ]}
        onChange={(mode) => applyRowMode(controller, path, view, mode)}
      />
      <div className="mt-2">
        {view.rowMode === 'fixed' ? (
          <HeightField
            key="fixed"
            label={t('panel.tableSettings.fixedHeight')}
            value={view.rowHeight}
            keys={['row', 'height']}
            base={unsetFloor}
            floor="positive"
            context={context}
          />
        ) : (
          <HeightField
            key="auto"
            label={t('panel.tableSettings.minHeight')}
            value={view.minHeight}
            keys={['row', 'minHeight']}
            base={unsetFloor}
            floor="zero"
            placeholder={String(unsetFloor)}
            context={context}
          />
        )}
        {/* There only while the rows are fixed (`minHeightRow`). */}
        <MinHeightOfFixedRows
          path={path}
          controller={controller}
          capabilities={capabilities}
          // Asked after a click on the row, so the field below is mounted.
          below={() => firstControl(header.current as HTMLDivElement)}
        />
        <div ref={header}>
          <HeightField
            label={t('panel.tableSettings.headerHeight')}
            value={view.headerHeight}
            keys={['header', 'height']}
            base={headerHeightBase(view)}
            floor="positive"
            placeholder={t('panel.tableSettings.auto')}
            context={context}
          />
        </div>
      </div>
    </>
  );
}
