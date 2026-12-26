// One row of a panel: the label on the left and its control on the right, or
// the control below the label at full width. It knows how the two are placed and
// tied together, and nothing about the value or the key.
//
// The columns are the label, the control, and room for one small button at the
// end of the row, so the controls of all rows line up whether or not a row has
// the button. The control stops growing at 200px: in a wide dialog a longer box
// only moves the value away from its label.

import { type ReactNode, useId } from 'react';
import { FIELD_LABEL } from './chrome';

/** What a control needs to be tied to its row. */
export interface PanelRowIds {
  /** The id the control of an `input` row takes. */
  readonly controlId: string;
  /** The id of the label's text. */
  readonly labelId: string;
  /** The id of the row's note, for the control of an `input` row; a `group`
   * row describes its own group. */
  readonly describedBy: string | undefined;
}

export interface PanelRowProps {
  readonly label: string;
  /** `input`: one control a `<label>` can point at. `group`: anything else (two
   * checkboxes, a colour swatch), named as a group. */
  readonly kind: 'input' | 'group';
  /** Place the control below the label, at full width. */
  readonly wide?: boolean;
  readonly children: (ids: PanelRowIds) => ReactNode;
}

const BESIDE = 'mb-2 grid grid-cols-[5.5rem_minmax(0,12.5rem)_1.25rem] items-baseline gap-x-1.5';
const BELOW = 'mb-2';

/** In both places `break-words` also breaks a key name, which has no spaces to wrap at. */
const LABEL = 'block min-w-0 break-words text-sm text-muted';
const LABEL_ABOVE = `${FIELD_LABEL} break-words`;

export function PanelRow({ label, kind, wide = false, children }: PanelRowProps) {
  const id = useId();
  const controlId = `${id}-control`;
  const labelId = `${id}-label`;
  const labelClass = wide ? LABEL_ABOVE : LABEL;
  const control = children({ controlId, labelId, describedBy: undefined });
  return (
    <div className={wide ? BELOW : BESIDE}>
      {kind === 'input' ? (
        <>
          <label id={labelId} htmlFor={controlId} className={labelClass}>
            {label}
          </label>
          <div className="min-w-0">{control}</div>
        </>
      ) : (
        <>
          <span id={labelId} className={labelClass}>
            {label}
          </span>
          {/* biome-ignore lint/a11y/useSemanticElements: a <fieldset> takes its name from a <legend> inside it, and the label here is in the other column. */}
          <div role="group" aria-labelledby={labelId} className="min-w-0">
            {control}
          </div>
        </>
      )}
    </div>
  );
}
