// The single-column form a canvas column selection (`…columns[n]`) opens:
// label, binding, format, name (`id`), width, and the column's own cell styling — the column
// identity the user just clicked, without hunting the parent table in the tree.
//
// The styling half is the rows of the column's own style (`TablePartFields`), pointed at
// `columns[n].style`. What the column holds decides which keys it takes, and which of them
// reach its cells and which its header label: a column of text, of QR codes, of images and
// of placed items (`cell:`) are four places of the key catalog. Under the rows is what no
// one key says: where the style as a whole applies.
//
// A row whose key is not set shows what the cells read from the body rows and the table
// under them (`toolbar/cascade`), so a bold body row shows here as bold. In a `cell:`
// column the column's own style is in turn a layer of every item in the cell.

import type { Op } from '@shojiku/designer-core';
import type { EditorController } from '../editor/useEditor';
import type { FormatCatalog } from '../engine/types';
import type { DefaultsSection } from '../hooks/useDocViews';
import { useI18n } from '../i18n/context';
import type { PaletteGroup } from '../palette/model';
import { BTN_SM, INPUT, PANEL, SECTION_TITLE } from '../ui/chrome';
import { ColumnContentFields } from './ColumnContentFields';
import { type ColumnRow, columnWidthOp } from './columnsModel';
import { Field, TextField } from './fields';
import { ItemIdField } from './ItemIdField';
import { registryNames } from './itemView';
import { applyPanelOp, plainTextOp } from './model';
import { bindingScopeFor, pickerOptions, scopeAuthorable } from './pickerModel';
import { TablePartFields } from './TablePartFields';

/** Where the style of a column applies, by what its cells hold; of a column of text
 * without one. */
const STYLE_NOTES: Readonly<Record<string, string>> = {
  qr_code: 'panel.column.styleHintDrawn',
  image: 'panel.column.styleHintDrawn',
  cell: 'panel.column.styleHintCell',
};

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
  /** Open the document settings that own a value of the column's style. */
  readonly onNavigateDefaults?: (section: DefaultsSection) => void;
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
  onNavigateDefaults,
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
          <TablePartFields
            context={{ controller, path, capabilities, floor, fontFamilies, onNavigateDefaults }}
          />
          <p className="m-0 mt-1 text-muted text-sm">
            {t(STYLE_NOTES[column.kind] ?? 'panel.column.styleHint', {
              textAlign: t('panel.field.textAlign'),
            })}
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
