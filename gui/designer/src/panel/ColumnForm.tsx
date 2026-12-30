// The single-column form a canvas column selection (`…columns[n]`) opens:
// label, binding, format, name (`id`), width, and the column's own cell styling — the column
// identity the user just clicked, without hunting the parent table in the tree.
//
// The styling half is the SAME four controls the table's header and body bands
// carry (`TableBandFields`), pointed at `columns[n].style` instead. That is the
// per-cell layer a business form actually needs: a money column right-aligned,
// a quantity column centred.
//
// The row band and the table are layers under a column (`toolbar/cascade`), which
// is what makes a bold row band show a checked Bold box here instead of an
// unchecked one. In a `cell:` column the column's own style is in turn a layer of
// every item in the cell.

import type { Op } from '@shojiku/designer-core';
import type { EditorController } from '../editor/useEditor';
import type { FormatCatalog } from '../engine/types';
import { useI18n } from '../i18n/context';
import type { PaletteGroup } from '../palette/model';
import { cascadeFor } from '../toolbar/cascade';
import { BTN_SM, INPUT, PANEL, SECTION_TITLE } from '../ui/chrome';
import { ColumnContentFields } from './ColumnContentFields';
import { type ColumnRow, columnWidthOp } from './columnsModel';
import { Field, TextField } from './fields';
import { ItemIdField } from './ItemIdField';
import { registryNames } from './itemView';
import { applyPanelOp, plainTextOp } from './model';
import { bindingScopeFor, pickerOptions, scopeAuthorable } from './pickerModel';
import { styleTarget } from './schema/styleTarget';
import { headerValignOffered, TableBandFields } from './TableBandFields';

/** A column's own cell style sits at `style.*` under the column itself. */
const COLUMN_STYLE_KEYS = ['style'] as const;

export interface ColumnFormProps {
  readonly controller: EditorController;
  /** The selected column's structural path (`…columns[n]`). */
  readonly path: string;
  readonly column: ColumnRow;
  readonly groups: readonly PaletteGroup[] | null;
  readonly params: string;
  /** The engine capability keys — gates the number-field currency variants
   * in the format suggestions (undefined = show). */
  readonly capabilities?: readonly string[];
  /** The engine's format catalog — what each pickable spelling RENDERS. */
  readonly formatCatalog?: FormatCatalog | null;
  /** The engine-default floor for the cell-style cascade (unset inherited
   * property → its real engine default). */
  readonly floor?: Readonly<Record<string, unknown>>;
  /** Select another node — a `cell:` column's jump into its cell frame. */
  readonly onSelectPath?: (path: string) => void;
  /** The host's font families — the cell style's family suggestions. */
  readonly fontFamilies: readonly string[];
}

export function ColumnForm({
  controller,
  path,
  column,
  groups,
  params,
  capabilities,
  formatCatalog = null,
  floor,
  onSelectPath,
  fontFamilies,
}: ColumnFormProps) {
  const { t } = useI18n();
  const scope = bindingScopeFor(controller.read, path);
  const options = pickerOptions(groups, scope, params);
  // A column of a BOUND table resolves against its row, so it gets the same
  // document-scope escape the panel's column list offers.
  const rowScoped = scope !== null;
  const documentOptions =
    rowScoped && scopeAuthorable(capabilities) ? pickerOptions(groups, null, params) : undefined;
  const dispatch = (op: Op) => {
    controller.apply(op);
  };
  const drawn = column.kind === 'qr_code' || column.kind === 'image';
  const valign = headerValignOffered(capabilities);
  const hintWords = {
    background: t('panel.field.backgroundColor'),
    textAlign: t('panel.field.textAlign'),
    verticalAlign: t('panel.field.verticalAlign'),
  };
  // The items of a `cell` column place themselves, so its vertical alignment
  // reaches the label alone; without that control there is nothing to tell apart.
  const cellHint =
    column.kind === 'cell' && valign ? 'panel.column.styleHintCell' : 'panel.column.styleHint';
  return (
    <aside className={PANEL} aria-label={t('panel.title')}>
      <div>
        <section className="mb-4">
          <h3 className={SECTION_TITLE}>{t('panel.section.column')}</h3>
          <Field label={t('panel.column.label')}>
            <input
              key={column.label}
              type="text"
              className={INPUT}
              defaultValue={column.label}
              onBlur={(event) => {
                if (event.currentTarget.value !== column.label) {
                  dispatch(plainTextOp(path, ['label'], event.currentTarget.value));
                }
              }}
            />
          </Field>
          <ColumnContentFields
            controller={controller}
            path={path}
            column={column}
            binding={{
              options,
              documentOptions,
              rowScoped,
              formatRegistry: registryNames(controller.read('formats')),
              formatCatalog,
            }}
            capabilities={capabilities}
          />
          {/* `TextField` (explicit htmlFor/id) rather than the wrapping-label
              `Field`: the unit badge's text would otherwise fold into the
              computed label — the bare label would read as word+"pt" run together to a screen reader. A
              column width is commonly a `%`, and the badge shows only while
              the value is bare, i.e. while the pt is the invisible one. */}
          {/* The column's own name: a column `id:` gives one box-index
              placement per cell, and is what a host's asset policy keys a
              column's dynamic images by. */}
          <ItemIdField key={path} controller={controller} path={path} />
          <TextField
            label={t('panel.column.width')}
            value={column.width}
            unit="pt"
            unitHint={t('stepper.unitHint')}
            onCommit={(value) => {
              if (value !== column.width) {
                applyPanelOp(controller, columnWidthOp(path, value));
              }
            }}
          />
        </section>
        <section className="mb-4">
          <h3 className={SECTION_TITLE}>{t('panel.column.style')}</h3>
          <TableBandFields
            ctx={cascadeFor(controller.read, styleTarget(controller.read, path), {
              floor,
              capabilities,
            })}
            path={path}
            keys={COLUMN_STYLE_KEYS}
            host={{
              fontFamilies,
              verticalAlign: valign,
              fill: true,
              // A QR code or an image is drawn centred and carries no text, so
              // the type controls would change nothing on its cells.
              typography: !drawn,
            }}
            onOp={(op) => applyPanelOp(controller, op)}
          />
          {/* Not decoration trivia: a column's own alignment also wins for its
              header LABEL over whatever the header row sets
              (docs/engine/table.md), so the control reaches two places and the
              panel has to say which. */}
          <p className="m-0 mt-1 text-muted text-sm">
            {drawn
              ? t(
                  valign ? 'panel.column.styleHintDrawn' : 'panel.column.styleHintDrawnNoValign',
                  hintWords,
                )
              : t(cellHint, hintWords)}
          </p>
        </section>
        {column.hasCell && onSelectPath !== undefined ? (
          // A `cell:` column draws a container per row; its padding, fill and
          // border are the frame's, one level in.
          <button type="button" className={BTN_SM} onClick={() => onSelectPath(`${path}.cell`)}>
            {t('panel.frame.edit.columnCell')}
          </button>
        ) : null}
      </div>
    </aside>
  );
}
