// Why the circle around a text is not drawn, for the two places that need it: the
// circle's own section, and the direction that takes it away. The engine skips
// the circle on a vertical block (`vertical_text_unsupported`).

import type { ReadFn } from '@shojiku/designer-core';
import { useI18n } from '../i18n/context';
import { verticalBlock } from './spanConversion';
import { readTextMark } from './textMarkModel';

/** The sentence, where the text at `path` is vertical and has a circle. */
export function MarkVerticalNote({ read, path }: { readonly read: ReadFn; readonly path: string }) {
  const { t } = useI18n();
  return readTextMark(read, path).state !== 'absent' && verticalBlock(read, path) ? (
    <p className="mt-1 text-[11px] leading-relaxed text-muted">
      {t('panel.itemSection.typesetting.markVertical')}
    </p>
  ) : null;
}
