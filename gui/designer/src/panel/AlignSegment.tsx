// The left / center / right buttons of a text alignment, as the column sheet has them
// for each of its columns: one click there, where a list would take two.

import { enumValues } from '@shojiku/designer-core';
import type { ReactNode } from 'react';
import { useI18n } from '../i18n/context';
import { IconAlignCenter, IconAlignLeft, IconAlignRight } from '../ui/icons';
import { Segmented } from '../ui/Segmented';
import { styleOptionLabel } from './styleLabels';

/** The icon of each alignment. A value without one shows its label alone. */
const ICONS: Readonly<Record<string, ReactNode>> = {
  left: <IconAlignLeft size={15} />,
  center: <IconAlignCenter size={15} />,
  right: <IconAlignRight size={15} />,
};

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
        icon: ICONS[option],
      }))}
      // A native radio fires no change for the already-checked option, so
      // re-picking the alignment the cascade already yields authors nothing —
      // which is the same outcome `alignWire` would reach anyway.
      onChange={onChange}
    />
  );
}
