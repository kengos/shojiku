// The body of a table's 「見出し行の書式」 / 「本文行の書式」 sections: the rows of the row's
// style (`TablePartFields`), then its named styles behind the 「名前付きスタイル」
// disclosure — those of the body rows with the even rows' (`row.alternateStyleNames`)
// beside them. Split from `TableStyleSection`, whose `TableStyleContext` it takes, so the
// move-to-a-sheet promise made there holds for these bodies too.

import { useI18n } from '../i18n/context';
import { AdvancedStyles, namesAt } from './AdvancedStyles';
import { HiddenHeaderNote } from './HiddenHeaderNote';
import type { FallbackFocus } from './schema/rowFocus';
import { takesStyle } from './schema/styleRowList';
import { TablePartFields } from './TablePartFields';
import type { TableStyleContext } from './TableStyleSection';
import { readTableStyle } from './tableStyleModel';

export function TableBandBody({
  context,
  band,
  fallbackFocus,
}: {
  readonly context: TableStyleContext;
  readonly band: 'header' | 'row';
  readonly fallbackFocus?: FallbackFocus;
}) {
  const { t } = useI18n();
  const { path, controller, capabilities } = context;
  const raw = controller.read(path);
  const list = (keys: readonly string[], label?: string) => ({
    keys,
    names: namesAt(raw, keys),
    label,
  });
  const lists =
    band === 'header'
      ? [list(['header', 'styleNames'])]
      : [
          list(['row', 'styleNames']),
          list(['row', 'alternateStyleNames'], t('panel.tableStyle.evenRowStyles')),
        ];
  return (
    <>
      <HiddenHeaderNote hidden={band === 'header' && readTableStyle(raw).hiddenHeader} />
      <TablePartFields context={context} part={band} fallbackFocus={fallbackFocus} />
      {takesStyle({ kind: 'tableStyle', place: band }, capabilities) ? (
        <AdvancedStyles controller={controller} path={path} lists={lists} />
      ) : null}
    </>
  );
}
