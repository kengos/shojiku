// What a document's text becomes after a batch, tried on a copy: a plan that
// must know the result, or that there is none, before it touches the document.

import { Editor, type Op } from '@shojiku/designer-core';

const bytes = (text: string): number => new TextEncoder().encode(text).length;

type Scratch =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly reason: 'aliased' | 'too_large' };

const TOO_LARGE: Scratch = { ok: false, reason: 'too_large' };

/** The text after `ops` on a scratch editor, held to `maxBytes`. A text that
 * does not parse, and a batch refused for anything but a YAML alias, count as
 * too large to handle. */
export function applyScratch(text: string, ops: readonly Op[], maxBytes: number): Scratch {
  let after = text;
  if (ops.length > 0) {
    try {
      const scratch = Editor.create(text, { maxBytes });
      const result = scratch.applyAll(ops);
      if (!result.ok) {
        return result.error.code === 'aliased' ? { ok: false, reason: 'aliased' } : TOO_LARGE;
      }
      after = scratch.text();
    } catch {
      return TOO_LARGE;
    }
  }
  return bytes(after) > maxBytes ? TOO_LARGE : { ok: true, text: after };
}
