// Minting a binding-declaration NAME and planning the `{name}` that stands for
// one binding — the write-side counterpart of `text/declModel`'s reading. The
// insert menus and the switch from data to text plan through the same
// `planReference`.
//
// Minimal wire: a declaration is planned ONLY where neither the bare `{key}`
// grammar nor a declaration the item already has says the same (a key outside
// the interpolation charset, the `scope: document` escape out of a row scope, a
// placeholder, a format the grammar cannot carry), so templates the GUI already
// produces stay byte-unchanged. One parser: whether a name is writable as `{name}` is
// decided by round-tripping it through `chipWire`, never by restating the
// engine's charset.
//
// Every name here is an untrusted string (`__proto__` is a legal YAML key), so
// the taken set is a real `Set` and declarations are walked as map entries.

import { chipFormatOf, chipWire, chipWireWithFormat } from './chipModel';
import type { Declaration, PendingDecl } from './declModel';
import { interpolationKeys } from './interpolate';

/** The stem a minted name falls back to when the key strips to nothing (a
 * fully non-ASCII key) or to something that cannot open a plain YAML key. */
const DEFAULT_STEM = 'f';

const DIGITS = '0123456789';

/** Keep only the characters an interpolation name may carry, decided by
 * round-tripping each one through the ONE segment parser — never a second
 * spelling of the engine's name charset. Iterates code points, so an astral
 * character drops whole. */
function stripToName(key: string): string {
  let out = '';
  for (const char of key) {
    if (chipWire(char) !== null) {
      out += char;
    }
  }
  return out;
}

/** Whether a stripped name may be used as-is: a name that begins with a digit
 * or a dot (`1`, `1.5`, `.inf`) reads as a non-string scalar once it becomes a
 * YAML map key, so a name we INVENT never starts with one. The engine's
 * charset still governs the rest of the name. */
function opensPlainKey(name: string): boolean {
  const first = name[0];
  return first !== undefined && first !== '.' && !DIGITS.includes(first);
}

/** A declaration name together with the exact wire slice referencing it. The
 * mint proves the round-trip, so no call site re-derives the grammar. */
export interface DeclName {
  readonly name: string;
  readonly wire: string;
}

/** The name a declaration for `key` gets: the key stripped to the name
 * charset when that spelling is free, else the stem carrying the smallest
 * free number.
 *
 * TOTAL — `taken` is finite, so `stem1 … stem{size+1}` cannot all be taken
 * (pigeonhole). That bounds the loop AND spares every caller a refusal path
 * that could never be reached in a running editor. */
export function mintDeclName(key: string, taken: ReadonlySet<string>): DeclName {
  const base = stripToName(key);
  const usable = opensPlainKey(base);
  if (usable && !taken.has(base)) {
    return { name: base, wire: `{${base}}` };
  }
  const stem = usable ? base : DEFAULT_STEM;
  let n = 1;
  while (taken.has(`${stem}${n}`)) {
    n += 1;
  }
  const name = `${stem}${n}`;
  return { name, wire: `{${name}}` };
}

/** What a reference has to say. A `format` or `placeholder` of `null` means
 * "none", and an ABSENT one "any": an insert menu knows only the field, so it
 * takes whatever a declaration it finds says of the other two. */
export interface Reference {
  readonly key: string;
  readonly scope: 'document' | null;
  readonly format?: string | null;
  readonly placeholder?: string | null;
}

/** The context a reference is planned against. */
export interface InsertContext {
  /** The enclosing array scope key, `null` at document scope. */
  readonly scope: string | null;
  /** The names the item declares. `null` for one whose declaration names no
   * key: it stands for nothing, but `{name}` still reads through it. */
  readonly declared: ReadonlyMap<string, Declaration | null>;
  readonly pending: readonly PendingDecl[];
  /** The editor's current wire text — the names it already uses are taken. */
  readonly text: string;
  /** Every field key the menu offers: a minted name must not shadow one, or
   * the engine reports `binding_shadows_key` against a name we invented. */
  readonly offeredKeys: readonly string[];
  /** Names the item's OTHER surfaces already interpolate (its `link.url`, its
   * spans). The engine resolves EVERY surface of an item through the one
   * declaration map, so minting a name one of them uses would silently
   * redirect that surface to this field. */
  readonly otherNames: readonly string[];
}

/** The planned reference. */
export interface ChipInsert {
  /** The wire slice the chip stands for (`{key}`, `{name}` or
   * `{name:format}`). */
  readonly wire: string;
  /** The interpolation name inside it — the chip's metadata lookup key. */
  readonly name: string;
  /** The declaration to write with the text, `null` when the wire says
   * everything without a new one. */
  readonly decl: PendingDecl | null;
}

/** What `{name}` means for `ref`, and the declaration that would make it so. */
interface Need {
  /** The format goes in the text (`{name:format}`), which beats the one a
   * declaration has. */
  readonly inline: string | null;
  /** The scope as the engine reads it: outside a row the two are the same. */
  readonly escapesRow: boolean;
  /** Whether `{key}` with no declaration says it, given that it can be
   * written. */
  readonly bare: boolean;
  /** Whether `{name}` says it through `decl`. */
  readonly saidBy: (decl: Declaration) => boolean;
}

function needOf(ref: Reference, inRow: boolean): Need {
  const { key, format = null, placeholder } = ref;
  const fits = chipFormatOf(chipWireWithFormat('{f}', format)) === format;
  const inline = fits ? format : null;
  const escapes = (scope: 'document' | null) => inRow && scope === 'document';
  const escapesRow = escapes(ref.scope);
  return {
    inline,
    escapesRow,
    bare: !escapesRow && fits && (placeholder ?? null) === null,
    saidBy: (decl) =>
      decl.key === key &&
      escapes(decl.scope) === escapesRow &&
      (placeholder === undefined || (decl.placeholder ?? null) === placeholder) &&
      (ref.format === undefined || inline !== null || (decl.format ?? null) === format),
  };
}

/** A new declaration of `ref`. It takes the key as its name when that
 * redirects nothing: `{key}` read the same field before. */
function declare(ref: Reference, need: Need, ctx: InsertContext, known: InsertContext['declared']) {
  const { key, scope, format, placeholder } = ref;
  const taken = new Set([...ctx.offeredKeys, ...interpolationKeys(ctx.text)]);
  if (!need.escapesRow) {
    taken.delete(key);
  }
  for (const name of [...known.keys(), ...ctx.otherNames]) {
    taken.add(name);
  }
  const { name, wire } = mintDeclName(key, taken);
  const decl: PendingDecl = {
    name,
    key,
    scope,
    ...(typeof format === 'string' && need.inline === null ? { format } : {}),
    ...(typeof placeholder === 'string' ? { placeholder } : {}),
  };
  return { wire: chipWireWithFormat(wire, need.inline), name, decl };
}

/** Plan the `{name}` that says exactly `ref`: the key's own name when it does,
 * else the first declared name that does (one staged earlier counts), else a
 * new declaration. "First" is in the order written, except that names that are
 * whole numbers come first (JavaScript's key order). */
export function planReference(ref: Reference, ctx: InsertContext): ChipInsert {
  const need = needOf(ref, ctx.scope !== null);
  // A staged declaration is written over one of the same name.
  const known = new Map<string, Declaration | null>(ctx.declared);
  for (const decl of ctx.pending) {
    known.set(decl.name, decl);
  }
  const says = (name: string) => {
    const decl = known.get(name);
    return decl === undefined ? need.bare : decl !== null && need.saidBy(decl);
  };
  for (const name of [ref.key, ...known.keys()]) {
    // An externally authored name may be unreferenceable (the engine's
    // `invalid_binding_name`); a fresh one is the repair.
    const wire = chipWire(name);
    if (wire !== null && says(name)) {
      return { wire: chipWireWithFormat(wire, need.inline), name, decl: null };
    }
  }
  return declare(ref, need, ctx, known);
}
