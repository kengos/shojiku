// The atomic content-mode switch (text ⇄ data): remove the key that is present
// and seed the target, so the item always has exactly one content key and one
// undo step reverts the whole switch.
//
// The seed CARRIES THE BINDING ACROSS: a text of one expression becomes the
// `data:` it stands for, and a `data:` becomes `{key}` or `{key:format}`. What
// that grammar cannot say (a placeholder, `scope: document` out of a row, a key
// or a format outside its characters) goes to the item's `bindings:` map and
// comes back from it, so only mixed text, which no `data:` can hold, is dropped.
//
// Names and keys are untrusted strings (`__proto__` is a legal YAML key), so a
// declaration is looked up with `Object.hasOwn` and taken names in a `Set`.

import type { Op, SnippetValue } from '@shojiku/designer-core';
import type { ChipContext } from '../text/chipContext';
import { chipFormatOf, chipWire, chipWireWithFormat } from '../text/chipModel';
import { mintDeclName } from '../text/declMint';
import { otherSurfaceNames } from '../text/declModel';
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

/** The item's declaration of `name`, when it is one the engine could resolve. */
function declarationOf(
  bindings: Record<string, unknown>,
  name: string,
): { readonly key: string; readonly decl: Record<string, unknown> } | undefined {
  const decl = Object.hasOwn(bindings, name) ? record(bindings[name]) : undefined;
  return decl !== undefined && typeof decl.key === 'string' && decl.key !== ''
    ? { key: decl.key, decl }
    : undefined;
}

function toDataOps(path: string, view: ItemView, ctx: SwitchContext): Op[] {
  const ops: Op[] = view.hasText ? [{ op: 'removeKey', path, keys: ['text'] }] : [];
  const set = (key: string, value: string) => {
    ops.push({ op: 'setScalar', path, keys: ['data', key], value });
  };
  const expr = loneExpression(view.text);
  if (expr === null) {
    set('key', '');
    return ops;
  }
  const bindings = record(ctx.item?.bindings) ?? {};
  const declared = declarationOf(bindings, expr.name);
  set('key', declared?.key ?? expr.name);
  if (declared?.decl.scope === 'document') {
    set('scope', 'document');
  }
  // An inline `:format` wins over the declaration's, as in the engine.
  const format = expr.format ?? declared?.decl.format;
  if (typeof format === 'string' && format !== '') {
    set('format', format);
  }
  // An empty placeholder is kept: it silences the blank-value warning.
  if (typeof declared?.decl.placeholder === 'string') {
    set('placeholder', declared.decl.placeholder);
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
): { readonly text: string; readonly decl?: { name: string; value: SnippetValue } } {
  const { dataKey: key } = view;
  if (key === '') {
    return { text: ctx.restore };
  }
  const { chips, item } = ctx;
  const bare = chipWire(key);
  const format = view.format === '' ? null : view.format;
  const inline = (wire: string) => chipWireWithFormat(wire, format);
  if (!chips.canDeclare) {
    return { text: bare === null ? ctx.restore : inline(bare) };
  }
  const placeholder = record(item?.data)?.placeholder;
  const formatFits = chipFormatOf(inline('{f}')) === format;
  // Outside a row the two scopes are the same, so `document` says nothing.
  const escapesRow = view.dataScope === 'document' && chips.scope !== null;
  const declared = Object.keys(record(item?.bindings) ?? {});
  if (
    bare !== null &&
    formatFits &&
    !escapesRow &&
    typeof placeholder !== 'string' &&
    // A name already declared would resolve to that declaration instead.
    !declared.includes(key)
  ) {
    return { text: inline(bare) };
  }
  const taken = new Set([...chips.options, ...chips.documentOptions].map((row) => row.key));
  if (!escapesRow) {
    // Declaring a field under its own key redirects nothing.
    taken.delete(key);
  }
  for (const name of [...declared, ...otherSurfaceNames(item)]) {
    taken.add(name);
  }
  const { name, wire } = mintDeclName(key, taken);
  const value: SnippetValue = {
    key,
    ...(view.dataScope === 'document' ? { scope: 'document' } : {}),
    ...(formatFits || format === null ? {} : { format }),
    ...(typeof placeholder === 'string' ? { placeholder } : {}),
  };
  return { text: inline(wire), decl: { name, value } };
}

function toTextOps(path: string, view: ItemView, ctx: SwitchContext): Op[] {
  const ops: Op[] = view.hasData ? [{ op: 'removeKey', path, keys: ['data'] }] : [];
  const { text, decl } = dataAsText(view, ctx);
  if (decl !== undefined) {
    ops.push({ op: 'putValue', path, keys: ['bindings', decl.name], value: decl.value });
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
