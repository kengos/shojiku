// The body of a table's 「見出し行の書式」 / 「本文行の書式」 sections: the band's
// format controls (`TableBandFields`) over its cascade context, then its named
// styles behind the 「名前付きスタイル」 disclosure — the body band's with its even rows'
// (`row.alternateStyleNames`) beside it. Split from `TableStyleSection`, whose
// `TableStyleContext` it takes, so the move-to-a-sheet promise made there holds
// for these bodies too.

import type { Op } from '@shojiku/designer-core';
import { useI18n } from '../i18n/context';
import { cascadeFor } from '../toolbar/cascade';
import { AdvancedStyles, namesAt } from './AdvancedStyles';
import { HiddenHeaderNote } from './HiddenHeaderField';
import { applyPanelOp } from './model';
import { styleTarget } from './schema/styleTarget';
import { bodyValignOffered, headerValignOffered, TableBandFields } from './TableBandFields';
import type { TableStyleContext } from './TableStyleSection';
import { readTableStyle } from './tableStyleModel';

/** The key paths the two bands own under the table item. */
const HEADER_KEYS = ['header', 'style'] as const;
const ROW_KEYS = ['row', 'style'] as const;

/** One band section's body: the header band (with the note that its fields
 * paint nothing while the row is hidden) or the body band, then the band's
 * named styles behind the 「名前付きスタイル」 disclosure — the body band's with its
 * even rows' list beside it. */
export function TableBandBody({
  context,
  band,
}: {
  readonly context: TableStyleContext;
  readonly band: 'header' | 'row';
}) {
  const { t } = useI18n();
  const { path, controller, capabilities, fontFamilies } = context;
  const raw = controller.read(path);
  const ctx = cascadeFor(controller.read, styleTarget(controller.read, path, band), context);
  const onOp = (op: Op | null) => applyPanelOp(controller, op);
  if (band === 'row') {
    return (
      <>
        <TableBandFields
          ctx={ctx}
          path={path}
          keys={ROW_KEYS}
          host={{
            fontFamilies,
            verticalAlign: bodyValignOffered(capabilities),
            fill: true,
          }}
          onOp={onOp}
        />
        <AdvancedStyles
          controller={controller}
          path={path}
          lists={[
            { keys: ['row', 'styleNames'], names: namesAt(raw, ['row', 'styleNames']) },
            {
              keys: ['row', 'alternateStyleNames'],
              names: namesAt(raw, ['row', 'alternateStyleNames']),
              label: t('panel.tableStyle.evenRowStyles'),
            },
          ]}
        />
      </>
    );
  }
  return (
    <>
      <HiddenHeaderNote hidden={readTableStyle(raw).hiddenHeader} />
      <TableBandFields
        ctx={ctx}
        path={path}
        keys={HEADER_KEYS}
        host={{
          fontFamilies,
          verticalAlign: headerValignOffered(capabilities),
          fill: true,
        }}
        onOp={onOp}
      />
      <AdvancedStyles
        controller={controller}
        path={path}
        lists={[{ keys: ['header', 'styleNames'], names: namesAt(raw, ['header', 'styleNames']) }]}
      />
    </>
  );
}
