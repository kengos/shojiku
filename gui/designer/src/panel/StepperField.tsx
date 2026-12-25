// The property panel's ▲▼ stepper field: `StepperInput` with its label above it,
// and an optional `?` beside the label.

import { type ReactNode, useId } from 'react';
import { LabelAbove } from './fields';
import { StepperInput, type StepperInputProps } from './StepperInput';

export interface StepperFieldProps extends Omit<StepperInputProps, 'id'> {
  /** An optional `?` beside the label — the slot `NumericComboField` already
   * carries, so the panel has ONE shape for "this field needs a sentence of
   * explanation" rather than a second. It replaces a hint PARAGRAPH beside the
   * control: a four-line explanation wrapping next to a small input is a line
   * back in a cramped panel, which is the reason `BorderDiagram` states for
   * putting its own whole explanation behind a `?`. */
  readonly help?: ReactNode;
}

export function StepperField({ help, ...input }: StepperFieldProps) {
  const id = useId();
  return (
    <LabelAbove label={input.label} htmlFor={id} help={help}>
      <StepperInput id={id} {...input} />
    </LabelAbove>
  );
}
