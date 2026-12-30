// What is said under an unset field: the value as a description, for a control
// that shows it only as a placeholder, which not every screen reader reads, and
// the source line. Each is a paragraph, so the two are read apart.

import type { DefaultsSection } from '../hooks/useDocViews';
import { useI18n } from '../i18n/context';
import { SourceLine } from './SourceLine';
import type { ValueSource } from './valueInEffect';

/** What there is to say about the value of an unset field. */
export interface UnsetSaid {
  /** The value, where the control draws it as its placeholder. */
  readonly placeholder: string | undefined;
  /** The place in the document that made the value. */
  readonly source: ValueSource | null;
  /** The value as written, where the control cannot show it. */
  readonly unread: string | undefined;
  /** The value is one for each side of a box. */
  readonly bySide?: true;
  /** Say that the key is not set, on a control that looks the same with the
   * value it shows written out. */
  readonly notSet?: boolean;
}

/** Whether there is a note to draw at all. */
export function hasUnsetNote(said: UnsetSaid): boolean {
  return hasVisibleNote(said) || said.placeholder !== undefined;
}

/** Whether the note has a line one can see. */
export function hasVisibleNote({ source, notSet = false }: UnsetSaid): boolean {
  return source !== null || notSet;
}

export function UnsetNote({
  said: { placeholder, source, unread, bySide, notSet = false },
  onSource,
}: {
  readonly said: UnsetSaid;
  readonly onSource: ((section: DefaultsSection) => void) | undefined;
}) {
  const { t } = useI18n();
  return (
    // `relative` keeps the hidden paragraph inside the row it belongs to.
    <div className="relative">
      {placeholder === undefined ? null : (
        <p className="sr-only">{t('panel.schema.unsetValue', { value: placeholder })}</p>
      )}
      {source === null ? null : (
        <SourceLine source={source} unread={unread} bySide={bySide} onOpen={onSource} />
      )}
      {notSet ? <p className="m-0 mt-0.5 text-sm text-muted">{t('color.unset')}</p> : null}
    </div>
  );
}
