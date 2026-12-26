// The × at the end of a set field's row: it removes the key, so the row goes
// back to what it shows without one. The name says which field, since one view
// draws many of them; the bubble says it to a reader who sees only the ×. Not
// an `IconButton`: that is at least 36px wide, and the row's last column is
// 20px.

import { useI18n } from '../../i18n/context';
import { IconClose } from '../../ui/icons';
import { TipBubble } from '../../ui/TipBubble';

export function ClearButton({
  field,
  onClear,
}: {
  /** The field's name. */
  readonly field: string;
  readonly onClear: () => void;
}) {
  const { t } = useI18n();
  const label = t('panel.schema.clear', { field });
  return (
    <span className="group/tip relative inline-flex">
      <button
        type="button"
        aria-label={label}
        className="inline-flex h-6 w-5 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 text-muted hover:bg-surface hover:text-text"
        onClick={onClear}
      >
        <IconClose size={14} />
      </button>
      <TipBubble text={label} />
    </span>
  );
}
