// The small parts every styled-band control row is built from: the horizontal
// and vertical alignment segments, the on/off checkbox (bold, italic), and the
// line under a control that says where a value from elsewhere comes from. Split out of
// `TableBandFields` (which composes them into the band's control set) so the
// type-face row (`BandTypeFields`) and the column sheet's per-column row
// (`TableColumnCells`) reach the same parts without importing the whole set.

import { enumValues } from '@shojiku/designer-core';
import type { ReactNode } from 'react';
import { HelpHint } from '../help/HelpHint';
import { useI18n } from '../i18n/context';
import type { CascadeContext } from '../toolbar/cascade';
import { type EffectiveValue, effectiveValueIn } from '../toolbar/effective';
import { FIELD_LABEL } from '../ui/chrome';
import {
  IconAlignBottom,
  IconAlignCenter,
  IconAlignLeft,
  IconAlignMiddle,
  IconAlignRight,
  IconAlignTop,
} from '../ui/icons';
import { Segmented } from '../ui/Segmented';
import { styleOptionLabel } from './styleLabels';
import { UnsetField } from './UnsetField';
import { sourceOf } from './valueInEffect';

/** The icon of each alignment. A value without one shows its label alone. */
const ALIGN_ICONS: Readonly<Record<string, ReactNode>> = {
  left: <IconAlignLeft size={15} />,
  center: <IconAlignCenter size={15} />,
  right: <IconAlignRight size={15} />,
};

const VALIGN_ICONS: Readonly<Record<string, ReactNode>> = {
  top: <IconAlignTop size={15} />,
  middle: <IconAlignMiddle size={15} />,
  bottom: <IconAlignBottom size={15} />,
};

/** The three-way alignment control, shared by the band editors, the single-column
 * form, the column sheet's per-column row and the row-condition rules — one
 * control, one vocabulary, one set of glyphs, wherever a `textAlign` is picked. */
export function AlignSegment({
  value,
  describedBy,
  onChange,
}: {
  readonly value: string;
  /** The id of the line that describes the control, where there is one. */
  readonly describedBy?: string;
  readonly onChange: (value: string) => void;
}) {
  const { t } = useI18n();
  return (
    <Segmented
      ariaLabel={t('panel.field.textAlign')}
      describedBy={describedBy}
      value={value}
      options={enumValues('TextAlign').map((option) => ({
        value: option,
        label: styleOptionLabel(t, 'textAlign', option),
        icon: ALIGN_ICONS[option],
      }))}
      // A native radio fires no change for the already-checked option, so
      // re-picking the alignment the cascade already yields authors nothing —
      // which is the same outcome `alignWire` would reach anyway.
      onChange={onChange}
    />
  );
}

/** The top / middle / bottom control — `AlignSegment`'s vertical twin. */
export function VAlignSegment({
  value,
  describedBy,
  onChange,
}: {
  readonly value: string;
  /** The id of the line that describes the control, where there is one. */
  readonly describedBy?: string;
  readonly onChange: (value: string) => void;
}) {
  const { t } = useI18n();
  return (
    <Segmented
      ariaLabel={t('panel.field.verticalAlign')}
      describedBy={describedBy}
      value={value}
      options={enumValues('VerticalAlign').map((option) => ({
        value: option,
        label: styleOptionLabel(t, 'verticalAlign', option),
        icon: VALIGN_ICONS[option],
      }))}
      onChange={onChange}
    />
  );
}

/** One control of a band over the place in the document that made the value it
 * shows, while the band has none of its own. A value the engine starts at has no
 * such place, so nothing is said of it. */
export function BandField({
  effective,
  unread,
  children,
}: {
  readonly effective: EffectiveValue;
  /** The value as written, where the control cannot show it. */
  readonly unread?: string;
  /** The control, given the id of the line that describes it. */
  readonly children: (describedBy: string | undefined) => ReactNode;
}) {
  return (
    <UnsetField
      own={effective.own}
      source={sourceOf(effective)}
      unread={unread}
      onSource={undefined}
    >
      {children}
    </UnsetField>
  );
}

/** The name of a segmented control, and a `?` beside it where there is something
 * to say about its value. */
export function BandLabel({ label, help }: { readonly label: string; readonly help?: string }) {
  const { t } = useI18n();
  const name = <span className={FIELD_LABEL}>{label}</span>;
  return help === undefined ? (
    name
  ) : (
    <span className="flex items-center gap-1">
      {name}
      <HelpHint label={t('panel.section.helpLabel', { title: label })} title={label} body={help} />
    </span>
  );
}

/** One on/off property (bold, italic) as a checkbox over its effective value. */
export function BandToggle({
  ctx,
  property,
  onValue,
  label,
  onToggle,
}: {
  readonly ctx: CascadeContext;
  readonly property: string;
  readonly onValue: string;
  readonly label: string;
  readonly onToggle: (eff: EffectiveValue, on: boolean) => void;
}) {
  const eff = effectiveValueIn(ctx, property);
  return (
    <BandField effective={eff}>
      {(describedBy) => (
        <label className="mt-1 flex w-fit items-center gap-1.5 text-sm text-text">
          <input
            type="checkbox"
            checked={eff.value === onValue}
            aria-describedby={describedBy}
            onChange={(event) => onToggle(eff, event.currentTarget.checked)}
          />
          {label}
        </label>
      )}
    </BandField>
  );
}
