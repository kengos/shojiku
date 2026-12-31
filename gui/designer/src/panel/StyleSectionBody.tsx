// What one section of the decoration tab holds: the rows of its style keys, and the
// picture of the border where the section has it. The fill stands above the picture
// and the other rows go on under it.

import { type ReactNode, useRef } from 'react';
import type { FieldEdit } from './schema/fieldEdit';
import type { OfferedField } from './schema/fieldOffer';
import type { KeyRowList } from './schema/keyRowList';
import { firstControl } from './schema/rowFocus';
import { SchemaFields } from './schema/SchemaFields';

export interface StyleSectionBodyProps {
  readonly rows: KeyRowList;
  /** The picture of the border; none for a section without it. */
  readonly picture?: ReactNode;
  readonly onEdit: (edit: FieldEdit) => void;
  /** What takes the focus when no row follows one that went away. */
  readonly fallbackFocus: () => HTMLElement | undefined;
}

export function StyleSectionBody({
  rows: { fields, values, context },
  picture,
  onEdit,
  fallbackFocus,
}: StyleSectionBodyProps) {
  const underPicture = useRef<HTMLDivElement>(null);
  const rows = (shown: readonly OfferedField[], next: () => HTMLElement | undefined) => (
    <SchemaFields
      fields={shown}
      values={values}
      context={context}
      onEdit={onEdit}
      fallbackFocus={next}
    />
  );
  if (picture === undefined) {
    return rows(fields, fallbackFocus);
  }
  const above = fields.filter((field) => field.key === 'backgroundColor');
  return (
    <>
      {rows(above, () => firstControl(underPicture.current as HTMLDivElement) ?? fallbackFocus())}
      {picture}
      <div ref={underPicture}>
        {rows(
          fields.filter((field) => !above.includes(field)),
          fallbackFocus,
        )}
      </div>
    </>
  );
}
