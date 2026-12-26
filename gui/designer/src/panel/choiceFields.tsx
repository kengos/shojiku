// The property panel's CHOICE widgets — a datalist-backed combo, a select, and
// a checkbox group. Split out of `fields.tsx`, which keeps the base widgets
// (`Field` wraps the first two here).
//
// They do NOT share one commit rule. `SelectField` and `CheckboxList` are
// CONTROLLED and commit on change — a discrete pick is already the value.
// `ComboField` still accepts free text, so it stays UNCONTROLLED like
// `TextField`: `defaultValue` + commit-on-blur, keyed by value so it reseeds on
// its own external change and not on a sibling's commit. It does NOT carry
// `TextField`'s reseed nonce, and does not need one — every `ComboField`
// consumer stores the typed string VERBATIM, whether as an op (`plainTextOp`,
// via the locale/currency/metadata/style-tab callers) or into a local draft
// (`StyleFormFields` builds no op at all). Nothing here normalises, so the
// value in the key always moves with the entry.

import type { ReactNode } from 'react';
import { FIELD_LABEL, INPUT } from '../ui/chrome';
import { Field } from './fields';

export interface ComboFieldProps {
  readonly label: string;
  /** The id of the element that describes the input, such as a field's note. */
  readonly describedBy?: string;
  readonly value: string;
  /** Shown while the input is empty. */
  readonly placeholder?: string;
  readonly options: readonly string[];
  readonly listId: string;
  readonly onCommit: (value: string) => void;
}

/** A free-text input backed by a datalist of suggestions — a picker of known
 * names that still accepts a typed value (the format field: registry names as
 * suggestions, free entry allowed; a typo surfaces as a live diagnostic). */
export function ComboField({
  label,
  describedBy,
  value,
  placeholder,
  options,
  listId,
  onCommit,
}: ComboFieldProps) {
  return (
    <Field label={label}>
      <input
        key={value}
        aria-describedby={describedBy}
        type="text"
        className={INPUT}
        defaultValue={value}
        placeholder={placeholder}
        list={listId}
        onBlur={(event) => onCommit(event.currentTarget.value)}
      />
      <datalist id={listId}>
        {options.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
    </Field>
  );
}

/** A closed select's options plus the AUTHORED value when the list does not
 * carry it — a legal value from a newer engine or a hand edit must show as
 * itself, not as "not set" that the next pick silently overwrites. */
export function withAuthored(options: readonly string[], value: string): readonly string[] {
  return value === '' || options.includes(value) ? options : [...options, value];
}

export interface SelectInputProps {
  /** The select's id, for a layout that ties its label by id. Omitted inside a
   * `<label>` that wraps the select. */
  readonly id?: string;
  /** The id of the element that describes the select, such as a row's note. */
  readonly describedBy?: string;
  readonly value: string;
  readonly options: readonly string[];
  readonly noneLabel: string;
  readonly onCommit: (value: string) => void;
  /** Wire spelling → display label for one option (localized enum wording).
   * Absent → the wire spelling is shown as-is. The committed value is always
   * the wire spelling, never the label. */
  readonly optionLabel?: (option: string) => string;
}

/** The select alone, without its label. */
export function SelectInput({
  id,
  describedBy,
  value,
  options,
  noneLabel,
  onCommit,
  optionLabel,
}: SelectInputProps) {
  return (
    <select
      id={id}
      aria-describedby={describedBy}
      className={INPUT}
      value={value}
      onChange={(event) => onCommit(event.currentTarget.value)}
    >
      <option value="">{noneLabel}</option>
      {options.map((option) => (
        <option key={option} value={option}>
          {optionLabel === undefined ? option : optionLabel(option)}
        </option>
      ))}
    </select>
  );
}

export interface SelectFieldProps extends Omit<SelectInputProps, 'id'> {
  readonly label: string;
}

export function SelectField({ label, ...input }: SelectFieldProps) {
  return (
    <Field label={label}>
      <SelectInput {...input} />
    </Field>
  );
}

export interface CheckboxListProps {
  readonly label: string;
  /** An optional `?` rendered beside the legend, for a group whose NAME does not
   * let a reader infer what it does. Passed in rather than resolved here: this
   * widget carries no catalog knowledge, and only some of its callers need one. */
  readonly help?: ReactNode;
  readonly options: readonly string[];
  readonly selected: readonly string[];
  readonly emptyLabel: string;
  readonly onToggle: (name: string, on: boolean) => void;
}

// A group of labelled checkboxes as a semantic `<fieldset>`/`<legend>` (its
// group role + accessible name come for free). It does NOT wrap in `Field`
// (whose element is a `<label>`) — each checkbox owns its own `<label>`, and
// nesting labels is invalid HTML that breaks label association.
export function CheckboxList({
  label,
  help,
  options,
  selected,
  emptyLabel,
  onToggle,
}: CheckboxListProps) {
  return (
    // The group is named by `aria-label`, not by its legend, and that is what
    // makes the `?` safe to put ON the legend line: a `<fieldset>`'s accessible
    // name is otherwise its legend's whole SUBTREE, so a nested help button
    // would fold its own name into the group's ("Styles" becoming "Styles
    // What a named style is"). `aria-label` wins over the legend in the name
    // computation, so the group keeps the label verbatim whether or not a
    // caller passes help. The legend stays for the visible heading.
    <fieldset className="mb-2 block border-0 p-0" aria-label={label}>
      <legend className={`${FIELD_LABEL} flex items-center gap-1`}>
        {label}
        {help}
      </legend>
      {options.length === 0 ? (
        <span className="m-0 text-muted">{emptyLabel}</span>
      ) : (
        <span className="flex flex-col gap-0.5">
          {options.map((option) => (
            <label key={option} className="flex items-center gap-2">
              <input
                type="checkbox"
                className="accent-accent"
                checked={selected.includes(option)}
                onChange={(event) => onToggle(option, event.currentTarget.checked)}
              />
              {option}
            </label>
          ))}
        </span>
      )}
    </fieldset>
  );
}
