// The rows of one style in a form that has no sections: the common ones at once
// (`usualFirst`), then the picture of the border where the place has it, and the
// others in 「その他の設定」 under the headings of their sections. No section here has
// a `?`, so a row says what its key does at this place (`withPlaceHelp`).

import { type ReactNode, useRef } from 'react';
import { useI18n } from '../i18n/context';
import type { FieldEdit } from './schema/fieldEdit';
import { firstControl } from './schema/rowFocus';
import { SchemaDisclosure } from './schema/SchemaDisclosure';
import { SchemaFields } from './schema/SchemaFields';
import type { StyleRows } from './schema/styleRows';
import { usualFirst } from './schema/styleSections';
import { withPlaceHelp } from './schema/styleWords';

export function StylePlaceRows({
  place,
  picture = null,
  onEdit,
}: {
  readonly place: StyleRows;
  /** The picture of the border; none for a place without it. */
  readonly picture?: ReactNode;
  readonly onEdit: (edit: FieldEdit) => void;
}) {
  const { t } = useI18n();
  const root = useRef<HTMLDivElement>(null);
  const underUsual = useRef<HTMLDivElement>(null);
  const { usual, others } = usualFirst(place.fields);
  const rows = { values: place.values, context: withPlaceHelp(t, place), onEdit };
  // The elements are asked for after a click on a row, so they are mounted.
  const first = () => firstControl(root.current as HTMLDivElement);
  return (
    <div ref={root}>
      <SchemaFields
        {...rows}
        fields={usual}
        fallbackFocus={() => firstControl(underUsual.current as HTMLDivElement) ?? first()}
      />
      <div ref={underUsual} className="mt-1">
        {picture}
        <SchemaDisclosure {...rows} fields={others} fallbackFocus={first} />
      </div>
    </div>
  );
}
