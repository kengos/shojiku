// What a document's text becomes after a batch, tried on a copy: a plan that
// must know the result, or that there is none, before it touches the document.

import { Editor, type Op } from '@shojiku/designer-core';

export const bytes = (text: string): number => new TextEncoder().encode(text).length;

/** The text after `ops` on a scratch editor, or `null` when the text does not
 * parse or the batch is refused. */
export function applyScratch(text: string, ops: readonly Op[], maxBytes: number): string | null {
  if (ops.length === 0) {
    return text;
  }
  try {
    const scratch = Editor.create(text, { maxBytes });
    return scratch.applyAll(ops).ok ? scratch.text() : null;
  } catch {
    return null;
  }
}
