// The schema gallery page body: one section per field kind (`schemaGallery`),
// one row per state, each row the real `SchemaFields` over that one field.
// Nothing is written back — the example value stays as it is, and the last
// `FieldEdit` the field reports is printed beside the row.

import { useState } from 'react';
import type { FieldEdit } from '../panel/schema/fieldEdit';
import { SchemaFields } from '../panel/schema/SchemaFields';
import { widgetFor } from '../panel/schema/widgets';
import type { SchemaContext } from '../panel/schema/widgetTypes';
import { type GalleryCase, type GallerySection, schemaGallery } from './gallerySections';

const STATE_LABEL = {
  unset: 'unset',
  set: 'set',
  unshowable: 'unshowable',
  outOfRange: 'out of range',
} as const;

type GalleryContext = Omit<SchemaContext, 'shape'>;

const DEFAULT_CONTEXT: GalleryContext = { unset: 'initial' };

function Row({
  section,
  entry,
  context,
}: {
  readonly section: GallerySection;
  readonly entry: GalleryCase;
  readonly context: GalleryContext;
}) {
  const [last, setLast] = useState<FieldEdit | undefined>(undefined);
  // `SchemaFields` draws no row for a key with no control and no value.
  const empty = entry.state === 'unset' && widgetFor(section.field.spec) === undefined;
  return (
    <fieldset
      aria-label={STATE_LABEL[entry.state]}
      className="grid grid-cols-[8rem_20rem_1fr] items-start gap-x-4 border-0 border-t border-solid border-border m-0 min-w-0 px-0 py-2"
    >
      <span className="text-sm text-muted">{STATE_LABEL[entry.state]}</span>
      {empty ? (
        <span className="text-sm text-muted">nothing to draw</span>
      ) : (
        <SchemaFields
          fields={[section.field]}
          values={entry.values}
          context={{ ...context, shape: shapeOf(section) }}
          onEdit={setLast}
        />
      )}
      {last === undefined ? null : (
        <code className="text-xs text-muted">last edit: {JSON.stringify(last)}</code>
      )}
    </fieldset>
  );
}

export function SchemaGallery({
  context = DEFAULT_CONTEXT,
  sections = schemaGallery(),
}: {
  readonly context?: GalleryContext;
  readonly sections?: readonly GallerySection[];
}) {
  return (
    <div className="flex flex-col gap-6 p-4">
      {sections.map((section) => (
        <section key={section.title} aria-label={heading(section)}>
          <h2 className="m-0 mb-2 text-base font-semibold text-text">{heading(section)}</h2>
          {section.cases.map((entry) => (
            <Row key={entry.state} section={section} entry={entry} context={context} />
          ))}
        </section>
      ))}
    </div>
  );
}

/** The catalog shape the section's example key is of. */
function shapeOf({ source }: GallerySection): string {
  return source.surface === 'style' ? 'Style' : source.surface.replace('item:', 'Item.');
}

function heading({ title, source }: GallerySection): string {
  return `${title} — ${source.key} (${source.surface})`;
}
