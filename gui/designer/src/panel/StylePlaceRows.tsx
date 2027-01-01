// The rows of one style in a form that has no sections: the common ones at once
// (`usualFirst`), then the picture of the border where the place has it, and the
// others in 「その他の設定」 under the headings of their sections. No section here has
// a `?`, so a row says what its key does at this place (`withPlaceHelp`).

import { type ReactNode, type RefObject, useRef } from 'react';
import { useI18n } from '../i18n/context';
import type { FieldEdit } from './schema/fieldEdit';
import { type FallbackFocus, firstControl } from './schema/rowFocus';
import { SchemaDisclosure } from './schema/SchemaDisclosure';
import { SchemaFields } from './schema/SchemaFields';
import type { StyleRowList } from './schema/styleRowList';
import { usualFirst } from './schema/styleSections';
import { withPlaceHelp } from './schema/styleWords';

export function StylePlaceRows({
  place,
  picture = null,
  onEdit,
  fallbackFocus,
}: {
  readonly place: StyleRowList;
  /** The picture of the border; none for a place without it. */
  readonly picture?: ReactNode;
  readonly onEdit: (edit: FieldEdit) => void;
  /** What takes the focus when the last row goes, and these go with it. */
  readonly fallbackFocus?: FallbackFocus;
}) {
  const { t } = useI18n();
  const root = useRef<HTMLDivElement>(null);
  const underUsual = useRef<HTMLDivElement>(null);
  const { usual, others } = usualFirst(place.fields, place.surface);
  const rows = { values: place.values, context: withPlaceHelp(t, place), onEdit };
  // Asked once a row is gone, which can take the place off the page.
  const within = ({ current }: RefObject<HTMLDivElement | null>) =>
    current === null ? undefined : firstControl(current);
  const first = () => within(root) ?? fallbackFocus?.();
  return (
    <div ref={root}>
      <SchemaFields {...rows} fields={usual} fallbackFocus={() => within(underUsual) ?? first()} />
      <div ref={underUsual} className="mt-1">
        {picture}
        <SchemaDisclosure {...rows} fields={others} fallbackFocus={first} />
      </div>
    </div>
  );
}
