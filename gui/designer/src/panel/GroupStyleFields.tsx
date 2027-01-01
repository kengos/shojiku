// A header group's 「書式」 part, below its label and span on `GroupForm`: the rows of the
// group's own style, then its named styles behind the 「名前付きスタイル」 disclosure.
//
// The layers under a group are the engine's (`engine/layout/src/engine/table/span.rs`),
// as the key catalog lists them: the TABLE's inherited style, not the header row's. Its
// fill and border are its OWN, painted over the group row's band, which is the engine's
// gray whatever `header.style.backgroundColor` says.
//
// An engine paints them only from `table.headerGroups.style.fill` on, which the catalog
// asks of those keys alone. Where no key has a row there is no part at all.

import { useI18n } from '../i18n/context';
import { SECTION_TITLE } from '../ui/chrome';
import { AdvancedStyles, namesAt } from './AdvancedStyles';
import type { FallbackFocus } from './schema/rowFocus';
import { takesStyle } from './schema/styleRowList';
import { type StyleRowsProps, styleRows } from './schema/styleRows';
import { TablePartFields } from './TablePartFields';

/** `context.path` is the group's own (`…headerGroups[n]`). */
export function GroupStyleFields({
  context,
  fallbackFocus,
}: {
  readonly context: StyleRowsProps;
  /** What takes the focus when the last row goes, and this part with it. */
  readonly fallbackFocus: FallbackFocus;
}) {
  const { t } = useI18n();
  const { controller, path, capabilities } = context;
  const { fields, surface } = styleRows(t, context, {});
  if (fields.length === 0) {
    return null;
  }
  return (
    <section className="mt-4">
      <h3 className={SECTION_TITLE}>{t('panel.headerGroup.format')}</h3>
      <TablePartFields context={context} fallbackFocus={fallbackFocus} />
      {takesStyle(surface, capabilities) ? (
        <AdvancedStyles
          controller={controller}
          path={path}
          lists={[{ keys: ['styleNames'], names: namesAt(controller.read(path), ['styleNames']) }]}
        />
      ) : null}
    </section>
  );
}
