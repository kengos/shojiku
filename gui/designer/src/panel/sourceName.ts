// What the place that made a value is called, in the one set of words the panel's
// source line and the toolbar's tooltip share, and the sentence the panel makes of
// it.

import type { Translate } from './styleLabels';
import type { ValueSource } from './valueInEffect';

const WORDS: Readonly<Record<Exclude<ValueSource['kind'], 'style'>, string>> = {
  header: 'toolbar.origin.header',
  row: 'toolbar.origin.row',
  table: 'toolbar.origin.table',
  container: 'toolbar.origin.inherited',
  document: 'toolbar.origin.default',
};

export function sourceName(t: Translate, source: ValueSource): string {
  return source.kind === 'style'
    ? t('toolbar.origin.style', { name: source.name })
    : t(WORDS[source.kind]);
}

/** The source of a value, with the value as written (`unread`) where the field
 * cannot show it. */
export function sourceText(t: Translate, source: ValueSource, unread?: string): string {
  const name = sourceName(t, source);
  return unread === undefined ? name : t('panel.source.unread', { source: name, value: unread });
}
