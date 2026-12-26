// The schema gallery's content as data: one section per field kind (a
// composite per `$defs` name), each holding the first catalog field of that
// kind and one example value per state a field is drawn in. Pure — the page
// that draws it is `SchemaGallery.tsx` (this file is not `schemaGallery.ts`: on a
// case-insensitive filesystem an extensionless `./SchemaGallery` import would
// find that `.ts` file before the `.tsx`).
//
// The example fields are found, not listed: the surfaces are read in order (a
// named style, then every item type in catalog order) and the first field of
// each kind is kept, except that `length` and `number` keep the first field
// with a lower bound (so an `outOfRange` row exists), else the first of the
// kind. A key the engine adds or reorders changes which key is used as the
// example, and a new kind or composite gets a section (with an `unset` row
// until `SAMPLES` holds values for it).

import {
  type CatalogField,
  type CatalogSurface,
  itemTypes,
  surfaceFields,
} from '@shojiku/designer-core';
import { COMPOSITES } from '../panel/schema/composites';
import type { FieldValues } from '../panel/schema/fieldEdit';

export type GalleryState = 'unset' | 'set' | 'unshowable' | 'outOfRange';

export interface GalleryCase {
  readonly state: GalleryState;
  readonly values: FieldValues;
}

export interface GallerySection {
  /** The FieldSpec kind, or `composite: <$defs name>` for a composite. */
  readonly title: string;
  /** Where the example field comes from. */
  readonly source: { readonly surface: 'style' | `item:${string}`; readonly key: string };
  readonly field: CatalogField;
  readonly cases: readonly GalleryCase[];
}

/** The example values of one kind: a value its control shows, and a value it
 * cannot show (omitted for a kind with no control, and for a control that can
 * show every value). */
export interface Sample {
  readonly set: unknown;
  readonly unshowable?: unknown;
}

const SAMPLES: Readonly<Record<string, Sample>> = {
  color: { set: '#336699', unshowable: 'blue' },
  // Assumes the first `sides` field's scalar is a color; the test "gives every
  // set value a control that shows it…" fails if not.
  sides: {
    set: '#336699',
    unshowable: { top: '#000000', right: '#336699', bottom: '#000000', left: '#336699' },
  },
  length: { set: '10mm', unshowable: { pt: 10 } },
  text: { set: 'Noto Sans JP', unshowable: ['Noto Sans JP'] },
  enum: { set: 'italic', unshowable: 42 },
  number: { set: 1.5, unshowable: { value: 1.5 } },
  percent: { set: 0.5, unshowable: { value: 0.5 } },
  // The control writes no key for a field's initial value, so an authored one gets
  // the read-only row. The first boolean's initial is `true`; the test "gives
  // every set value a control that shows it…" fails if that changes.
  boolean: { set: false, unshowable: 'yes' },
  ref: { set: 'title', unshowable: ['title'] },
  map: { set: { name: { key: 'customer_name' } } },
  opaque: { set: { href: 'https://example.com' } },
  'composite: TextCombineUpright': { set: 'all' },
  'composite: TextDecoration': { set: 'underline', unshowable: 'overline' },
};

function titleOf(field: CatalogField): string {
  const { spec } = field;
  return spec.kind === 'composite' ? `composite: ${spec.name}` : spec.kind;
}

/** The lower bound of a `length` / `number` field (`minimum` first, else
 * `exclusiveMinimum`); `undefined` for any other field or one with no lower bound. */
function lowerBound(field: CatalogField): number | undefined {
  const { spec } = field;
  if (spec.kind !== 'length' && spec.kind !== 'number') {
    return undefined;
  }
  return spec.bounds.minimum ?? spec.bounds.exclusiveMinimum;
}

/** The rows of one field: `unset` always, then the states `sample` holds.
 * `sample` is `undefined` for a kind or composite that `SAMPLES` has no entry
 * for; the field then gets only the `unset` row. `outOfRange` (one below the lower
 * bound) is added whenever the field has a lower bound, whatever the sample. */
export function galleryCases(
  field: CatalogField,
  sample: Sample | undefined,
): readonly GalleryCase[] {
  const at = (state: GalleryState, value: unknown): GalleryCase => ({
    state,
    values: { [field.key]: value },
  });
  const cases: GalleryCase[] = [{ state: 'unset', values: {} }];
  if (sample !== undefined) {
    cases.push(at('set', sample.set));
  }
  if (sample?.unshowable !== undefined) {
    cases.push(at('unshowable', sample.unshowable));
  }
  const bound = lowerBound(field);
  if (bound !== undefined) {
    cases.push(at('outOfRange', bound - 1));
  }
  return cases;
}

export function schemaGallery(): readonly GallerySection[] {
  const surfaces: readonly {
    readonly name: GallerySection['source']['surface'];
    readonly of: CatalogSurface;
  }[] = [
    { name: 'style', of: { kind: 'style' } },
    ...itemTypes().map((type) => ({
      name: `item:${type}` as const,
      of: { kind: 'item', type } as const,
    })),
  ];
  const sections = new Map<string, GallerySection>();
  for (const surface of surfaces) {
    for (const field of surfaceFields(surface.of, COMPOSITES)) {
      const title = titleOf(field);
      const kept = sections.get(title);
      // The first field of a kind, or a later bounded one over an unbounded one.
      if (
        kept === undefined ||
        (lowerBound(kept.field) === undefined && lowerBound(field) !== undefined)
      ) {
        const source = { surface: surface.name, key: field.key };
        sections.set(title, { title, source, field, cases: galleryCases(field, SAMPLES[title]) });
      }
    }
  }
  return [...sections.values()];
}
