// What the place that made a value is called, in the one set of words the panel's
// source line and the toolbar's tooltip share.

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
