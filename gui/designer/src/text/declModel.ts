// Named binding declarations (`bindings:`) as the chip editor READS them: the
// item-local map giving an interpolation NAME the full option set a bare
// `{key}` cannot carry — a params key outside the interpolation charset, and
// the `scope: document` escape out of a row scope
// (docs/engine/data-binding.md § Named binding declarations).
//
// This module is the narrowing/reading half; minting a name and planning an
// insertion live in `text/declMint`, and what a commit writes in
// `text/declCommit`. Two rules shape all three. **Minimal wire**: a declaration
// is authored only when the bare grammar cannot say it, so every template the
// GUI already produces is byte-unchanged. **One parser**: whether a name can be
// written as `{name}` is decided by round-tripping it through `chipWire` — the
// engine's `[A-Za-z0-9_.]` charset is never restated here, so the two cannot
// drift.
//
// Declaration names and params keys are untrusted strings (`__proto__` is a
// legal YAML key), so every lookup goes through a real `Map`/`Set` or
// `Object.entries`, never a plain-object table.

import type { ReadFn } from '@shojiku/designer-core';
import { readRecord, record } from '../wire/record';
import { type ChipMeta, type ChipOptionRow, chipMetaMap } from './chipModel';
import { interpolationKeys } from './interpolate';

/** One item-local declaration as the GUI reads and writes it. The insert menus
 * author only a key and a scope; the switch from data to text also writes the
 * `format` and `placeholder` the binding had. A declaration the GUI did not
 * mint is never rewritten. */
export interface Declaration {
  readonly key: string;
  /** `document` = the escape out of a row scope; `null` = the ambient scope
   * (the engine's default, which never serializes). */
  readonly scope: 'document' | null;
  /** Absent when the declaration names none. */
  readonly format?: string;
  /** Absent when the declaration has none. An empty one is kept: it silences
   * the engine's blank-value warning. */
  readonly placeholder?: string;
}

/** A declaration staged by a chip insertion, applied with the text at commit
 * so a cancelled edit leaves no orphan behind. */
export interface PendingDecl extends Declaration {
  readonly name: string;
}

/** Narrow an item's raw `bindings:` value to the declarations the GUI acts on.
 * Untrusted input degrades rather than throws: a non-map, a non-record entry
 * and a missing/empty/non-string `key` are dropped, a garbage `scope` reads as
 * the ambient one (the engine's own default), and a `format` or `placeholder`
 * that is not text reads as none.
 *
 * Deliberately UNCAPPED, unlike the palette's display lists: the count is
 * already bounded by the template's own size cap, every consumer here is one
 * linear pass, and nothing per-declaration reaches the DOM — while a cap would
 * hide names from the taken set, letting a minted one COLLIDE with a real
 * declaration and silently redirect a chip. */
export function narrowDeclarations(value: unknown): ReadonlyMap<string, Declaration> {
  const out = new Map<string, Declaration>();
  const map = record(value);
  if (map === undefined) {
    return out;
  }
  for (const [name, raw] of Object.entries(map)) {
    const decl = record(raw);
    if (decl === undefined) {
      continue;
    }
    const key = decl.key;
    if (typeof key !== 'string' || key === '') {
      continue;
    }
    out.set(name, {
      key,
      scope: decl.scope === 'document' ? 'document' : null,
      ...(typeof decl.format === 'string' && decl.format !== '' ? { format: decl.format } : {}),
      ...(typeof decl.placeholder === 'string' ? { placeholder: decl.placeholder } : {}),
    });
  }
  return out;
}

/** Every name `bindings:` declares: `null` for one that
 * [`narrowDeclarations`] drops. The engine reads `{name}` through the map
 * whatever the entry says, so such a name is not free, nor its own key. The
 * names are in the order written, except that names that are whole numbers
 * come first (JavaScript's key order). */
export function declaredNames(value: unknown): ReadonlyMap<string, Declaration | null> {
  const known = narrowDeclarations(value);
  return new Map(Object.keys(record(value) ?? {}).map((name) => [name, known.get(name) ?? null]));
}

/** The declarations the item at `path` already carries. */
export function readDeclarations(
  read: ReadFn,
  path: string,
): ReadonlyMap<string, Declaration | null> {
  return declaredNames(readRecord(read, path)?.bindings);
}

function collectNames(out: Set<string>, value: unknown): void {
  if (typeof value === 'string') {
    for (const name of interpolationKeys(value)) {
      out.add(name);
    }
  }
}

/** The names an item's `spans:` interpolate — both surfaces a span carries.
 * Shared by the three per-surface name sets below, which differ only in which
 * of the item's OWN keys they add beside it. A non-array `spans`, and a non-map
 * entry inside one, are skipped rather than thrown on.
 *
 * `skipLinkAt` omits ONE span's `link.url` — the surface being edited when the
 * editor is a fragment's link field. Its `text` is still collected: a name that
 * fragment's TEXT uses must survive a link edit. Deliberately UNCAPPED, unlike
 * `panel/spansModel`'s display list: a name held only by a span past the
 * display cap is still live, and a taken set that cannot see it lets a mint
 * collide with it. */
function collectSpanNames(
  out: Set<string>,
  map: Record<string, unknown>,
  skipLinkAt?: number,
): void {
  if (!Array.isArray(map.spans)) {
    return;
  }
  for (const [index, entry] of map.spans.entries()) {
    const span = record(entry);
    if (span === undefined) {
      continue;
    }
    collectNames(out, span.text);
    if (index !== skipLinkAt) {
      collectNames(out, record(span.link)?.url);
    }
  }
}

/** The interpolation names an item references OUTSIDE its own `text:` — its
 * `link.url` and its spans' `text:`/`link.url`, the surfaces the engine
 * resolves through the SAME declaration map (`validate/bindings/decl.rs`).
 * The edited `text:` is deliberately absent: the commit compares that surface
 * directly, so a name only these others still use survives the prune. */
export function otherSurfaceNames(item: unknown): ReadonlySet<string> {
  const out = new Set<string>();
  const map = record(item);
  if (map === undefined) {
    return out;
  }
  collectNames(out, record(map.link)?.url);
  collectSpanNames(out, map);
  return out;
}

/** [`otherSurfaceNames`]'s mirror for the LINK surface: the names an item
 * references outside its own `link.url` — its `text:` and its spans. Same rule,
 * one surface over: the edited surface is absent because the commit compares it
 * directly, and every other surface is present because minting a name one of
 * them uses would silently redirect it to this field. */
export function linkSurfaceNames(item: unknown): ReadonlySet<string> {
  const out = new Set<string>();
  const map = record(item);
  if (map === undefined) {
    return out;
  }
  collectNames(out, map.text);
  collectSpanNames(out, map);
  return out;
}

/** The third member of the family, for a SPAN's link field: the names the item
 * references outside the `link.url` of the span at `index` — its `text:`, its
 * own `link.url`, every span's `text`, and every OTHER span's `link.url`.
 *
 * Neither sibling above is usable here, and both fail in a way nothing reports.
 * `linkSurfaceNames` omits the item's `link.url` (so a mint could silently
 * redirect the item-level link) and includes the span URL being edited (so a
 * name only that URL uses could never be pruned); `otherSurfaceNames` omits the
 * item's `text:` and likewise includes the edited URL. One `bindings:` map
 * serves every surface an item has, which is what makes the omission a
 * redirection rather than a miss. */
export function spanLinkSurfaceNames(item: unknown, index: number): ReadonlySet<string> {
  const out = new Set<string>();
  const map = record(item);
  if (map === undefined) {
    return out;
  }
  collectNames(out, map.text);
  collectNames(out, record(map.link)?.url);
  collectSpanNames(out, map, index);
  return out;
}

/** [`otherSurfaceNames`] for the item at `path`. */
export function readOtherSurfaceNames(read: ReadFn, path: string): ReadonlySet<string> {
  return otherSurfaceNames(readRecord(read, path));
}

/** The chip label/sample table for one item: the ambient rows keyed by their
 * own key, PLUS one entry per declared name resolved through its declaration.
 * A declaration WINS over an ambient field of the same name (the engine's
 * `binding_shadows_key` rule reports exactly that redirection), and a
 * declaration pointing at no offered field still shows its KEY — the bare
 * alias would hide which data the chip stands for. */
export function chipMetaFor(
  options: readonly ChipOptionRow[],
  documentOptions: readonly ChipOptionRow[],
  declared: ReadonlyMap<string, Declaration | null>,
): ReadonlyMap<string, ChipMeta> {
  const ambient = chipMetaMap(options);
  const atDocument = chipMetaMap(documentOptions);
  const out = new Map(ambient);
  for (const [name, decl] of declared) {
    if (decl === null) {
      continue;
    }
    const source = decl.scope === 'document' ? atDocument : ambient;
    out.set(name, source.get(decl.key) ?? { label: decl.key, sample: '' });
  }
  return out;
}
