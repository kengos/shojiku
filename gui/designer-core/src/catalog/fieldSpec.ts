// How a key is edited, read from its catalog node's shape (see `defs.ts`):
// one `FieldSpec` kind per control a generic property renderer has. Only the
// shape and the `x-shojiku-*` keywords decide the kind — never a key's name —
// so a key the engine adds gets a control without a GUI table naming it.

import { type CatalogNode, defNode, isRequired, type ObjectNode, refName } from './defs';
import { enumSpec } from './enumValues';
import {
  boundsOf,
  type CatalogField,
  type FieldSpec,
  nonNullType,
  OPAQUE,
  scalarSpec,
} from './fieldKinds';

/** The `$defs` names a caller edits with editors of its own — anything with
 * `has`, so an editor registry `Map` serves as it is. */
export type CompositeNames = Pick<ReadonlySet<string>, 'has'>;

/** How deep `$ref`s, nullable wrappers, sides arms and map entries nest
 * before a node reads as `opaque` — the catalog's recursive shapes (a data
 * definition's `properties` map of definitions) would otherwise never end. */
export const MAX_SPEC_DEPTH = 8;

const SIDES = 'bottom,left,right,top';

/** The kind of `node`, with every `$ref` resolved against the catalog. A
 * `$ref` whose `$defs` name is in `composites` stops there as `composite`. */
export function fieldSpec(node: CatalogNode, composites: CompositeNames): FieldSpec {
  return specAt(node, composites, 0);
}

/** The fields `keys` name on `node`, in `keys` order. */
export function objectFields(
  node: ObjectNode,
  keys: readonly string[],
  composites: CompositeNames,
  depth = 0,
): readonly CatalogField[] {
  return keys.map((key) => {
    const child = node.properties[key];
    const capability = child['x-shojiku-capability'];
    return {
      key,
      spec: specAt(child, composites, depth),
      needs: capability === undefined ? [] : [capability],
      required: isRequired(node, key),
      initial: child['x-shojiku-initial'],
      condition: child['x-shojiku-effective-when'],
      inert: [],
      below: [],
    };
  });
}

function specAt(node: CatalogNode, composites: CompositeNames, depth: number): FieldSpec {
  if (depth > MAX_SPEC_DEPTH) {
    return OPAQUE;
  }
  if (node.$ref !== undefined) {
    return refSpec(node, node.$ref, composites, depth);
  }
  const units = node['x-shojiku-units'];
  if (units !== undefined) {
    return { kind: 'length', bounds: boundsOf(node), units };
  }
  if (node.anyOf !== undefined) {
    return nullableSpec(node, node.anyOf, composites, depth);
  }
  if (node.oneOf !== undefined) {
    return unionSpec(node, node.oneOf, composites, depth);
  }
  if (node.enum !== undefined) {
    return enumSpec(node) ?? OPAQUE;
  }
  return typedSpec(node, composites, depth);
}

/** A `$ref`: a composite by name, else the target with the referring node's
 * own keywords (bounds, markers) laid over it; a closed set keeps the name it
 * is defined under. */
function refSpec(
  node: CatalogNode,
  ref: string,
  composites: CompositeNames,
  depth: number,
): FieldSpec {
  const name = refName(ref);
  if (name !== undefined && composites.has(name)) {
    return { kind: 'composite', name };
  }
  const target = defNode(ref);
  if (target === undefined) {
    return OPAQUE;
  }
  const { $ref: _, ...own } = node;
  const spec = specAt({ ...target, ...own }, composites, depth + 1);
  return spec.kind === 'enum' ? { choice: name, ...spec } : spec;
}

/** Whether a value of any of `arms` is a number or any text: an input shows both as
 * they are, and what it writes is a text. */
function isNumberOrText(
  arms: readonly CatalogNode[],
  composites: CompositeNames,
  depth: number,
): boolean {
  const kinds = arms.map((arm) => specAt(arm, composites, depth).kind);
  return kinds.sort().join() === 'number,text';
}

/** `anyOf: [X, null]` is a nullable X, and `anyOf: [number, string]` a text; any
 * other `anyOf` is opaque. */
function nullableSpec(
  node: CatalogNode,
  anyOf: readonly CatalogNode[],
  composites: CompositeNames,
  depth: number,
): FieldSpec {
  const arms = anyOf.filter((arm) => arm.type !== 'null');
  if (arms.length !== 1) {
    return isNumberOrText(arms, composites, depth + 1) ? { kind: 'text' } : OPAQUE;
  }
  const { anyOf: _, ...own } = node;
  return specAt({ ...arms[0], ...own }, composites, depth + 1);
}

/** A `oneOf` of strings only is an enum; `oneOf [scalar, per-side map]` is
 * `sides`, with the union's own keywords (bounds) laid over the scalar arm. */
function unionSpec(
  node: CatalogNode,
  oneOf: readonly CatalogNode[],
  composites: CompositeNames,
  depth: number,
): FieldSpec {
  const choices = enumSpec(node);
  if (choices !== undefined) {
    return choices;
  }
  const scalars = oneOf.filter(
    (arm) =>
      Object.keys(arm.properties ?? {})
        .sort()
        .join() !== SIDES,
  );
  if (scalars.length === 1 && oneOf.length === 2) {
    const { oneOf: _, ...own } = node;
    return { kind: 'sides', scalar: specAt({ ...scalars[0], ...own }, composites, depth + 1) };
  }
  return OPAQUE;
}

function typedSpec(node: CatalogNode, composites: CompositeNames, depth: number): FieldSpec {
  const type = nonNullType(node.type);
  return type === 'object'
    ? mapSpec(node.additionalProperties, composites, depth)
    : scalarSpec(node, type);
}

/** An object is editable only as a map of named entries whose own keys the
 * catalog lists; a fixed-key object is opaque. An entry is a plain `$ref` or
 * an inline object — a nullable or keyword-carrying entry, which the catalog
 * does not write, reads as opaque. */
function mapSpec(
  entry: CatalogNode | boolean | undefined,
  composites: CompositeNames,
  depth: number,
): FieldSpec {
  if (typeof entry !== 'object') {
    return OPAQUE;
  }
  const target = entry.$ref === undefined ? entry : defNode(entry.$ref);
  const properties = target?.properties;
  if (properties === undefined) {
    return OPAQUE;
  }
  const object = { ...target, properties };
  return {
    kind: 'map',
    entry: objectFields(object, Object.keys(properties), composites, depth + 1),
  };
}
