// The line under an unset field that says which place in the document made the
// value it shows. A named style and the document defaults are edited in the
// document settings, so there the line is a button that opens them; any
// other line is text only, because no screen edits every kind of place an item
// can sit in. The style's name renders as React text.

import type { ReactNode } from 'react';
import type { DefaultsSection } from '../hooks/useDocViews';
import { useI18n } from '../i18n/context';
import { sourceName } from './sourceName';
import type { ValueSource } from './valueInEffect';

export interface SourceLineProps {
  readonly source: ValueSource;
  /** The value as written, where the field above cannot show it. */
  readonly unread?: string;
  /** Opens the part of the document settings that edits the source. Without it
   * the line is text only. */
  readonly onOpen?: (section: DefaultsSection) => void;
}

/** The part of the document settings that edits each kind of source. */
const SECTIONS: Readonly<Partial<Record<ValueSource['kind'], DefaultsSection>>> = {
  style: 'styles',
  document: 'defaults',
};

export function SourceLine({ source, unread, onOpen }: SourceLineProps) {
  const { t } = useI18n();
  const name = sourceName(t, source);
  const section = SECTIONS[source.kind];
  const text =
    unread === undefined ? name : t('panel.source.unread', { source: name, value: unread });
  let line: ReactNode = text;
  if (section !== undefined && onOpen !== undefined) {
    line = (
      <button
        type="button"
        aria-label={t('panel.source.open', { source: text, place: t('panel.effective.jump') })}
        className="max-w-full cursor-pointer break-words border-0 bg-transparent p-0 text-left text-muted underline hover:text-text"
        onClick={() => onOpen(section)}
      >
        {text}
      </button>
    );
  }
  return <p className="m-0 mt-0.5 break-words text-sm text-muted">{line}</p>;
}
