// The keys of the engine's catalog that take a number or a length, walked
// straight off the JSON Schema: a key typed as a number, and a key the schema
// puts no limit on, which takes a number like any other value. `fieldSpec` is
// not used here: it reads the same catalog for the panel, so a key it misreads
// would be missing on both sides.
//
// A key is spelled `<shape>.<key>`, the shape being the `$defs` name, with the
// `type:` of an `Item` or `Body` branch after it (`Item.table.cellPadding`). A
// map with no name of its own (a page size, one end of a line) and a map of the
// four sides are spelled at each place that uses them (`PageSpec.size.w`,
// `OptBox.margin.top`), and a list's entries as `OptBox.columns[]`.
//
// Node env only: it reads the committed catalog off disk.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CATALOG = fileURLToPath(
  new URL('../../../../../engine/authoring/reference/catalog.schema.json', import.meta.url),
);

type Nodes = Readonly<Record<string, SchemaNode>>;

/** The parts of a JSON Schema node the walk looks at. */
export interface SchemaNode {
  readonly type?: string | readonly string[];
  readonly const?: unknown;
  readonly enum?: readonly unknown[];
  readonly $ref?: string;
  readonly properties?: Nodes;
  readonly items?: SchemaNode;
  readonly oneOf?: readonly SchemaNode[];
  readonly anyOf?: readonly SchemaNode[];
  readonly allOf?: readonly SchemaNode[];
}

export interface CatalogSchema extends SchemaNode {
  readonly title?: string;
  readonly $defs: Nodes;
}

export function readCatalog(): CatalogSchema {
  return JSON.parse(readFileSync(CATALOG, 'utf8')) as CatalogSchema;
}

const SIDES = 'bottom,left,right,top';

/** A map of the four sides: its place says what it is, not its own name. */
function isSideMap({ properties = {} }: SchemaNode): boolean {
  return Object.keys(properties).sort().join() === SIDES;
}

function arms({ oneOf = [], anyOf = [], allOf = [] }: SchemaNode): readonly SchemaNode[] {
  return [...oneOf, ...anyOf, ...allOf];
}

/** The `type:` a branch of `Item` or `Body` is told apart by. */
function branchType({ properties }: SchemaNode): string | undefined {
  const tag = properties?.type?.const;
  return typeof tag === 'string' ? tag : undefined;
}

/** Whether the schema says nothing of the value: any one is taken, a number
 * among them. */
function takesAnything(node: SchemaNode): boolean {
  const { type, $ref, const: only, enum: listed } = node;
  return [type, $ref, only, listed].every((each) => each === undefined) && arms(node).length === 0;
}

/** Every key that takes a number or a length, sorted. */
export function numericKeys(schema: CatalogSchema): readonly string[] {
  const found = new Set<string>();

  const keysOf = (shape: string, { properties = {} }: SchemaNode) => {
    for (const [key, value] of Object.entries(properties)) {
      visit(`${shape}.${key}`, value);
    }
  };
  const visit = (place: string, node: SchemaNode): void => {
    const numeric = [node.type ?? []]
      .flat()
      .some((type) => type === 'number' || type === 'integer');
    if (numeric || takesAnything(node)) {
      found.add(place);
    }
    if (node.$ref !== undefined) {
      const target = schema.$defs[node.$ref.replace('#/$defs/', '')];
      // A map with a name is walked once, under that name.
      if (target.properties === undefined || isSideMap(target)) {
        visit(place, target);
      }
      return;
    }
    if (node.items !== undefined) {
      visit(`${place}[]`, node.items);
    }
    keysOf(place, node);
    for (const arm of arms(node)) {
      if (branchType(arm) === undefined) {
        visit(place, arm);
      }
    }
  };

  keysOf('Template', schema);
  for (const [name, def] of Object.entries(schema.$defs)) {
    if (!isSideMap(def)) {
      keysOf(name, def);
    }
    for (const arm of arms(def)) {
      const type = branchType(arm);
      if (type !== undefined) {
        keysOf(`${name}.${type}`, arm);
      }
    }
  }
  return [...found].sort();
}
