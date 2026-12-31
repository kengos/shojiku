// 「その他の設定」: the closed disclosure under a surface's own rows holding the
// catalog keys no hand-made control there edits. Closed, it still says how
// many of them the target sets — a value in effect behind a closed door is
// the "why does it look like this?" a non-engineer cannot answer — and the
// count leaves the title once it is open and the values are in view. The open
// state is component state and never reaches the template. Where no key has a row
// it draws nothing, so an open disclosure is never empty.

import type { CatalogField } from '@shojiku/designer-core';
import { type ReactNode, useId, useRef, useState } from 'react';
import { useI18n } from '../../i18n/context';
import { DisclosureToggle } from '../DisclosureToggle';
import { setCount } from './fieldEdit';
import { type FieldBlock, place, SchemaFields, type SchemaFieldsProps } from './SchemaFields';
import { sectionsOf } from './styleSections';

export interface SchemaDisclosureProps extends Omit<SchemaFieldsProps, 'layout'> {
  /** A note under the fields, shown while open (what a listed key does when
   * the label alone cannot say it). */
  readonly footer?: ReactNode;
  /** The strings of the title, where another disclosure stands beside this one:
   * `plain`, and `set` with the number of values set (`n`). */
  readonly titleKeys?: { readonly plain: string; readonly set: string };
}

const MORE = { plain: 'panel.schema.more', set: 'panel.schema.moreSet' };

/** The style sections under their headings, then the keys in none, set apart by a
 * rule: they are not of the section above them. */
function sectionBlocks(fields: readonly CatalogField[]): readonly FieldBlock[] {
  const { sections, rest } = sectionsOf(fields);
  return rest.length === 0 ? sections : [...sections, { ruled: sections.length > 0, fields: rest }];
}

export function SchemaDisclosure({
  footer = null,
  titleKeys = MORE,
  fallbackFocus,
  ...props
}: SchemaDisclosureProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const heading = useRef<HTMLButtonElement>(null);
  const { fields, values, context } = props;
  if (fields.every((field) => place(field, values, context) === null)) {
    return null;
  }
  const count = setCount(
    values,
    fields.map((field) => field.key),
  );
  return (
    <div className="mt-2">
      <DisclosureToggle
        buttonRef={heading}
        open={open}
        bodyId={bodyId}
        title={open || count === 0 ? t(titleKeys.plain) : t(titleKeys.set, { n: count })}
        onToggle={() => setOpen(!open)}
      />
      {open ? (
        <div id={bodyId} className="mt-1">
          <SchemaFields
            {...props}
            layout={sectionBlocks}
            fallbackFocus={() => heading.current ?? fallbackFocus?.()}
          />
          {footer}
        </div>
      ) : null}
    </div>
  );
}
