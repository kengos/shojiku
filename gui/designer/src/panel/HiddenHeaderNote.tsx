// The note that keeps the header band's fields honest while the header row is
// hidden (`header.visuallyHidden`). The switch is a row of the table-style
// section, beside the zebra toggle: a table-level decision an author looks for
// at the top. The note is about the header BAND's fields, so it stands with
// them, in the header-row section.
//
// It follows the authored value and no capability: a document can carry the key
// where this engine would not offer the switch.

import { useI18n } from '../i18n/context';

/** The note, rendered in the header-row section ABOVE the header band's fields —
 * the fields it is about. */
export function HiddenHeaderNote({ hidden }: { readonly hidden: boolean }) {
  const { t } = useI18n();
  // While the row is hidden the engine paints NONE of the header band's
  // fields (the cells resolve to alpha 0 and the band decoration is skipped),
  // so they are offered but ineffective — the same situation the
  // `ineffectiveFill` banner already names, and the same treatment. They stay
  // EDITABLE: unticking restores every one of them, and disabling would hide
  // values the document really carries.
  if (!hidden) {
    return null;
  }
  return (
    <p className="mb-2 rounded-sj bg-warn-bg px-2 py-1.5 text-sm text-warn-text">
      {t('panel.tableStyle.headerHiddenIgnored')}
    </p>
  );
}
