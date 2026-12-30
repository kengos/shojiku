// One row of a panel: the label on the left and its control on the right, or
// the control below the label at full width. It knows how the two are placed and
// tied together, and nothing about the value or the key.
//
// The columns are the label, the control, and room for one small button that
// acts on the row, so the controls of all rows line up whether or not a row has
// the button. The control stops growing at 200px: in a wide dialog a longer box
// only moves the value away from its label. Where the control is below the label,
// the button is on the label's line, in the same column as every other row's.
// A note about the row, such as where its value comes from, goes under the
// control, in the control's column; it is the control's description too.

import { type ReactNode, useId } from 'react';
import { FIELD_LABEL } from './chrome';

/** What a control needs to be tied to its row. */
export interface PanelRowIds {
  /** The id the control of an `input` row takes. */
  readonly controlId: string;
  /** The id of the label's text. */
  readonly labelId: string;
  /** The id of the row's note, for the control of an `input` row; a `group`
   * row describes its own group. `undefined` without a note. */
  readonly describedBy: string | undefined;
}

export interface PanelRowProps {
  readonly label: string;
  /** `input`: one control a `<label>` can point at. `group`: anything else (two
   * checkboxes, a colour swatch), named as a group. */
  readonly kind: 'input' | 'group';
  /** One small button after the label's words that explains the row (a `?`). It is
   * no part of the label, so it does not name the control. */
  readonly help?: ReactNode;
  /** Place the control below the label, at full width. */
  readonly wide?: boolean;
  /** One button at most 20px wide that acts on the whole row, at its end. It
   * comes after the control in the tab order. */
  readonly action?: ReactNode;
  /** What to say about the row under its control. It comes last in the tab order. */
  readonly note?: ReactNode;
  readonly children: (ids: PanelRowIds) => ReactNode;
}

const BESIDE = 'mb-2 grid grid-cols-[5.5rem_minmax(0,12.5rem)_1.25rem] items-baseline gap-x-1.5';
/** The first column is the label and control columns of `BESIDE` with their gap;
 * the last takes what is left of a wide dialog, for the control under them. */
const BELOW = 'mb-2 grid grid-cols-[minmax(0,18.75rem)_1.25rem_minmax(0,1fr)] items-baseline';

/** In both places `break-words` also breaks a key name, which has no spaces to wrap at. */
const LABEL = 'block min-w-0 break-words text-sm text-muted';
/** Beside a note the label takes its line too, so a label that wraps does not
 * push the note down. */
const LABEL_BESIDE_NOTE = `${LABEL} row-span-2`;
const LABEL_ABOVE = `${FIELD_LABEL} min-w-0 break-words pr-1.5`;

const CONTROL = 'min-w-0';
const CONTROL_BELOW = 'col-span-full row-start-2 min-w-0';

const NOTE = 'col-start-2 row-start-2 min-w-0';
const NOTE_BELOW = 'col-span-full row-start-3 min-w-0';

export function PanelRow({
  label,
  kind,
  help,
  wide = false,
  action,
  note,
  children,
}: PanelRowProps) {
  const id = useId();
  const controlId = `${id}-control`;
  const labelId = `${id}-label`;
  const describedBy = note === undefined ? undefined : `${id}-note`;
  const labelBeside = note === undefined ? LABEL : LABEL_BESIDE_NOTE;
  const labelClass = wide ? LABEL_ABOVE : labelBeside;
  // With help beside it, the label is one of two things in its cell.
  const cell = help === undefined ? labelClass : undefined;
  const controlClass = wide ? CONTROL_BELOW : CONTROL;
  const control = children({ controlId, labelId, describedBy });
  const name =
    kind === 'input' ? (
      <label id={labelId} htmlFor={controlId} className={cell}>
        {label}
      </label>
    ) : (
      <span id={labelId} className={cell}>
        {label}
      </span>
    );
  return (
    <div className={wide ? BELOW : BESIDE}>
      {help === undefined ? (
        name
      ) : (
        <div className={labelClass}>
          {name} <span data-row-help>{help}</span>
        </div>
      )}
      {kind === 'input' ? (
        <div className={controlClass}>{control}</div>
      ) : (
        // biome-ignore lint/a11y/useSemanticElements: a <fieldset> takes its name from a <legend> inside it, and the label here is in the other column.
        <div
          role="group"
          aria-labelledby={labelId}
          aria-describedby={describedBy}
          className={controlClass}
        >
          {control}
        </div>
      )}
      {action === undefined ? null : (
        <div className={wide ? 'col-start-2 row-start-1' : undefined}>{action}</div>
      )}
      {note === undefined ? null : (
        <div id={describedBy} className={wide ? NOTE_BELOW : NOTE}>
          {note}
        </div>
      )}
    </div>
  );
}
