// The `FieldSpec` vocabulary (see `fieldSpec.ts`), and the kinds a node with
// one scalar `type` reads as.

import type { Below, CatalogNode, StyleKeyCondition } from './defs';

/** The bounds a number is held to, on the resolved pt for a length. */
export interface FieldBounds {
  readonly minimum?: number;
  readonly exclusiveMinimum?: number;
  readonly maximum?: number;
}

/** What control edits a value. `null` (absent) is never a kind of its own: a
 * nullable node takes its non-null arm's kind, and clearing removes the key. */
export type FieldSpec =
  /** A closed set of strings: one `enum` list, one `const` per value, or a mix.
   * `choice` is the `$defs` name of the set, which `valueNeeds` takes; a set
   * written in place has none. */
  | { readonly kind: 'enum'; readonly choice?: string; readonly values: readonly string[] }
  /** A shape that lists its units (`x-shojiku-units`): a pt number, or a
   * string in one of `units`. */
  | { readonly kind: 'length'; readonly bounds: FieldBounds; readonly units: readonly string[] }
  /** A number. An `integer` reads as one too, with no mark of its own: today
   * no listed surface has an integer key, so a renderer that comes to one
   * must step it by whole numbers itself. `unit` is `'pt'` for a number marked
   * `x-shojiku-value-kind: points`, which takes no other unit; a number
   * without it has no unit (a line height, a share). */
  | { readonly kind: 'number'; readonly bounds: FieldBounds; readonly unit?: 'pt' }
  /** A number marked `x-shojiku-value-kind: fraction`: 0 to 1, shown as %. */
  | { readonly kind: 'percent' }
  | { readonly kind: 'boolean' }
  /** A string marked `x-shojiku-value-kind: color`: an `#rrggbb` string. */
  | { readonly kind: 'color' }
  /** A string marked `x-shojiku-ref`: it names something defined elsewhere
   * (`dataKey`, `format`, `style`, `item`, `font`, `locale`, `currency`,
   * `language`). A value that is none of the candidates can still be written. */
  | { readonly kind: 'ref'; readonly ref: string }
  /** Any other string, or a value that is a number or any string, such as the
   * `version` of a template: what is typed is written as a string. */
  | { readonly kind: 'text' }
  /** One value for all four sides, or a `top`/`right`/`bottom`/`left` map;
   * `scalar` is the one-value arm's kind. */
  | { readonly kind: 'sides'; readonly scalar: FieldSpec }
  /** A `$ref` the caller edits with its own editor, named by `$defs` name. */
  | { readonly kind: 'composite'; readonly name: string }
  /** An `additionalProperties` map of named entries, each an object of
   * `entry` fields. */
  | { readonly kind: 'map'; readonly entry: readonly CatalogField[] }
  /** Anything else: shown, never written. */
  | { readonly kind: 'opaque' };

/** One key of an object node, with what the engine says about it. */
export interface CatalogField {
  readonly key: string;
  readonly spec: FieldSpec;
  /** The capabilities a host must report for the key to have its effect, all of
   * them; empty = always on. */
  readonly needs: readonly string[];
  /** Whether the object is invalid without it. */
  readonly required: boolean;
  /** The value absence stands for, in wire form; `undefined` = none stated,
   * `null` = the place works it out itself. */
  readonly initial: unknown;
  /** What must hold for the key to do anything; `undefined` = nothing. Whether it
   * holds is the caller's to decide, since that depends on the document. */
  readonly condition: StyleKeyCondition | undefined;
  /** The values that are drawn like the initial value. */
  readonly inert: readonly string[];
  /** Where the engine looks for a style key next, a row for each part that reads
   * it; empty = nowhere, so the initial value comes after the place's own named
   * styles. */
  readonly below: readonly Below[];
}

export const OPAQUE: FieldSpec = { kind: 'opaque' };

/** The kind of a node whose `type` is the one scalar `type`. */
export function scalarSpec(node: CatalogNode, type: string | undefined): FieldSpec {
  switch (type) {
    case 'boolean':
      return { kind: 'boolean' };
    case 'number':
    case 'integer':
      return numberSpec(node);
    case 'string':
      return stringSpec(node);
    default:
      return OPAQUE;
  }
}

function numberSpec(node: CatalogNode): FieldSpec {
  const bounds = boundsOf(node);
  switch (node['x-shojiku-value-kind']) {
    case 'fraction':
      return { kind: 'percent' };
    case 'points':
      return { kind: 'number', bounds, unit: 'pt' };
    default:
      return { kind: 'number', bounds };
  }
}

function stringSpec(node: CatalogNode): FieldSpec {
  if (node['x-shojiku-value-kind'] === 'color') {
    return { kind: 'color' };
  }
  const ref = node['x-shojiku-ref'];
  return ref === undefined ? { kind: 'text' } : { kind: 'ref', ref };
}

/** The one type a `type` keyword names besides `null`, if exactly one. */
export function nonNullType(type: CatalogNode['type']): string | undefined {
  const types = (typeof type === 'string' ? [type] : (type ?? [])).filter((t) => t !== 'null');
  return types.length === 1 ? types[0] : undefined;
}

export function boundsOf(node: CatalogNode): FieldBounds {
  return { minimum: node.minimum, exclusiveMinimum: node.exclusiveMinimum, maximum: node.maximum };
}

export function isString(value: unknown): value is string {
  return typeof value === 'string';
}
