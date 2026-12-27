// The atomic content-mode switch (text ⇄ data): remove the key that is present
// and seed the target, so the item always has exactly one content key and one
// undo step reverts the whole switch.
//
// The seed CARRIES THE BINDING ACROSS: a text of one expression becomes the
// `data:` it stands for, and a `data:` becomes `{key}` or `{key:format}`. What
// that grammar cannot say (a placeholder, `scope: document` out of a row, a key
// or a format outside its characters) goes to the item's `bindings:` map, or is
// read through a declaration already there that says the same, and comes back
// from it, so only mixed text, which no `data:` can hold, is dropped.
//
// Names and keys are untrusted strings (`__proto__` is a legal YAML key), so
// declarations are read into a real `Map` and taken names into a `Set`.

import type { Op } from '@shojiku/designer-core';
import type { ChipContext } from '../text/chipContext';
import { chipWire, chipWireWithFormat } from '../text/chipModel';
import { declValue } from '../text/declCommit';
import { planReference } from '../text/declMint';
import {
  declaredNames,
  narrowDeclarations,
  otherSurfaceNames,
  type PendingDecl,
} from '../text/declModel';
import { parseRawSegments } from '../text/interpolate';
import { record } from '../wire/record';
import type { ContentMode, ItemView } from './itemView';

/** What the switch needs of the item beyond its `ItemView`. */
export interface SwitchContext {
  /** The item's raw map: its `bindings:`, its `data:` and its other surfaces. */
  readonly item: Record<string, unknown> | undefined;
  readonly chips: Pick<ChipContext, 'options' | 'documentOptions' | 'scope' | 'canDeclare'>;
  /** The mixed text the panel kept from an earlier switch, seeded when the
   * binding itself carries nothing. */
  readonly restore: string;
}

/** The expression a text consists of when it is NOTHING BUT one. Null for mixed
 * text (`{customer.name} 様`), which no single `data:` can hold. */
export function loneExpression(text: string): { name: string; format: string | null } | null {
  const segments = parseRawSegments(text);
  const only = segments.length === 1 ? segments[0] : undefined;
  return only === undefined || only.kind !== 'expr'
    ? null
    : { name: only.key, format: only.format };
}

function toDataOps(path: string, view: ItemView, ctx: SwitchContext): Op[] {
  const ops: Op[] = view.hasText ? [{ op: 'removeKey', path, keys: ['text'] }] : [];
  const set = (key: string, value: string) => {
    ops.push({ op: 'setScalar', path, keys: ['data', key], value });
  };
  const expr = loneExpression(view.text);
  if (expr === null) {
    // The declarations of a mixed text stay, unused (the engine warns with
    // `unused_binding`): switching straight back restores that text.
    set('key', '');
    return ops;
  }
  const declared = narrowDeclarations(ctx.item?.bindings).get(expr.name);
  set('key', declared?.key ?? expr.name);
  if (declared?.scope === 'document') {
    set('scope', 'document');
  }
  // An inline `:format` wins over the declaration's, as in the engine.
  const format = expr.format ?? declared?.format;
  if (format !== undefined) {
    set('format', format);
  }
  if (declared?.placeholder !== undefined) {
    set('placeholder', declared.placeholder);
  }
  if (declared !== undefined && !otherSurfaceNames(ctx.item).has(expr.name)) {
    // Another item may share the declaration through a YAML anchor.
    ops.push({ op: 'removeKey', path, keys: ['bindings', expr.name], unlessAliased: true });
  }
  return ops;
}

/** The text standing for the item's `data:`, with the declaration it needs. */
function dataAsText(
  view: ItemView,
  ctx: SwitchContext,
): { readonly text: string; readonly decl: PendingDecl | null } {
  const { dataKey: key } = view;
  const { chips, item } = ctx;
  const format = view.format === '' ? null : view.format;
  if (key === '') {
    return { text: ctx.restore, decl: null };
  }
  if (!chips.canDeclare) {
    const bare = chipWire(key);
    return { text: bare === null ? ctx.restore : chipWireWithFormat(bare, format), decl: null };
  }
  const placeholder = record(item?.data)?.placeholder;
  const { wire, decl } = planReference(
    {
      key,
      scope: view.dataScope === 'document' ? 'document' : null,
      format,
      placeholder: typeof placeholder === 'string' ? placeholder : null,
    },
    {
      scope: chips.scope,
      declared: declaredNames(item?.bindings),
      pending: [],
      text: '',
      offeredKeys: [...chips.options, ...chips.documentOptions].map((row) => row.key),
      otherNames: [...otherSurfaceNames(item)],
    },
  );
  return { text: wire, decl };
}

function toTextOps(path: string, view: ItemView, ctx: SwitchContext): Op[] {
  const ops: Op[] = view.hasData ? [{ op: 'removeKey', path, keys: ['data'] }] : [];
  const { text, decl } = dataAsText(view, ctx);
  if (decl !== null) {
    ops.push({ op: 'putValue', path, keys: ['bindings', decl.name], value: declValue(decl) });
  }
  ops.push({ op: 'setScalar', path, keys: ['text'], value: text });
  return ops;
}

/** The ops switching the item at `path` to `target`, applied as one batch.
 * An engine without `bindings:` refuses a file that has it, so against one the
 * switch to text keeps only what `{key:format}` can say. */
export function switchContentOps(
  path: string,
  view: ItemView,
  target: ContentMode,
  ctx: SwitchContext,
): Op[] {
  return target === 'data' ? toDataOps(path, view, ctx) : toTextOps(path, view, ctx);
}
