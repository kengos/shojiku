// The table's band styling: the 「表のスタイル」 section's body (a live
// miniature, Excel's preset gallery, the zebra switch with its stripe colour and
// the other settings of the banded rows, the hide-header switch). The header
// and body bands' own formatting is `TableBandBody`, over the same
// `TableStyleContext` defined here. Ordered
// the way the engine layers the bands (grid → header → body base → zebra → the
// conditional rules `RowConditions` owns), which is also the order Excel's
// table-design tab reads in. `TableDecorationSections` wraps each body in its
// collapsible section.
//
// It takes a `TableStyleContext` of its own rather than the property panel's prop
// bundle, and assumes nothing about the panel's ~255px column. That is deliberate:
// appearance editing is expected to move into a modal sheet, and these bodies
// should then move by changing WHERE they are rendered and nothing else. A test
// mounts them standalone to keep that true.

import { useI18n } from '../i18n/context';
import { cascadeFor } from '../toolbar/cascade';
import { bandFill, bandInk } from './bandInk';
import { SwatchRow } from './ruleInputs';
import { SectionKeyRows } from './SectionKeyRows';
import { StripeFields } from './StripeFields';
import type { StyleRowsProps } from './schema/styleRows';
import { styleTarget } from './schema/styleTarget';
import { TableMiniature, TableStyleGallery } from './TableStyleGallery';
import { TABLE_KEY_ROWS } from './tableKeyRows';
import { gridWidthOf, readTableStyle } from './tableStyleModel';
import { bandStyleOp, zebraToggleOp } from './tableStyleOps';
import { matchPreset, presetOps } from './tableStylePresets';

/** Everything the section needs, and nothing about where it is hosted: what the rows of
 * a style are made from, for the table. */
export type TableStyleContext = StyleRowsProps;

/** The 「Table style」 section's body. The caller gates it on `table.style`. */
export function TableStyleBody({ context }: { readonly context: TableStyleContext }) {
  const { t } = useI18n();
  const { path, controller, capabilities } = context;
  const raw = controller.read(path);
  const view = readTableStyle(raw);
  const gridWidth = gridWidthOf(raw);
  // The gallery reads the WIRE, not the cascade: a preset describes what it
  // AUTHORS, so a colour the table inherits must not make one read as active.
  const active = matchPreset(view, gridWidth);
  const band = (part: 'header' | 'row') =>
    cascadeFor(controller.read, styleTarget(controller.read, path, part), context);
  const header = band('header');
  const headerInk = bandInk(header);
  const rowInk = bandInk(band('row'));
  return (
    <>
      <TableMiniature
        headerFill={bandFill(header).value}
        headerColor={headerInk.color}
        headerBold={headerInk.bold}
        zebra={view.zebra}
        rowFill={rowInk.fill}
        rowColor={rowInk.color}
        gridless={gridWidth === '0'}
        hiddenHeader={view.hiddenHeader}
      />
      <TableStyleGallery
        active={active}
        onPick={(id) => {
          const ops = presetOps(path, view, gridWidth, id);
          if (ops.length > 0) {
            controller.applyAll(ops);
          }
        }}
      />
      <label className="mb-2 flex items-center gap-1.5 text-sm text-text">
        <input
          type="checkbox"
          checked={view.zebra !== ''}
          onChange={() => controller.apply(zebraToggleOp(path, view.zebra))}
        />
        {t('panel.tableStyle.zebra')}
      </label>
      {/* The stripe's colour, only while there is a stripe: the checkbox SEEDS
          a default, this is where it is changed afterwards. */}
      {view.zebra === '' ? null : (
        <div className="mb-2 pl-5">
          <SwatchRow
            label={t('panel.tableStyle.zebraColor')}
            value={view.zebra}
            onCommit={(value) =>
              controller.apply(bandStyleOp(path, 'zebra', 'backgroundColor', value))
            }
          />
        </div>
      )}
      <div className="mb-2">
        <StripeFields context={context} />
      </div>
      {/* The peer of the zebra switch, not a detail of the header band: both
          are table-level decisions an author looks for without opening
          anything. */}
      <SectionKeyRows
        {...TABLE_KEY_ROWS.style(path)}
        controller={controller}
        capabilities={capabilities}
      />
    </>
  );
}
