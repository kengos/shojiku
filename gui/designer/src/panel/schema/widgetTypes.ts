// The shapes a catalog-driven field section is assembled from: what the host
// supplies once for the whole section (`SchemaContext`), and what one control
// is (`Widget`) — a kind's control and a composite editor have this one shape.

import type { CatalogField, SnippetValue } from '@shojiku/designer-core';
import type { ReactNode } from 'react';
import type { DefaultsSection } from '../../hooks/useDocViews';
import type { EffectiveValue } from '../../toolbar/effective';
import type { PanelRowProps } from '../../ui/PanelRow';
import type { FormatOption } from '../formatModel';
import type { PickerOption } from '../pickerModel';
import type { Translate, Wording } from '../styleLabels';

/** The `x-shojiku-ref` kinds whose names a text box suggests. */
export type SuggestedRef = 'font' | 'locale' | 'currency' | 'language';

/** What a reference field offers, by the `x-shojiku-ref` kind it names: the
 * options of a picker, or the names a text box suggests. A kind with nothing here
 * is typed as plain text. */
export interface RefOptions extends Readonly<Partial<Record<SuggestedRef, readonly string[]>>> {
  readonly dataKey?: readonly PickerOption[];
  readonly format?: readonly FormatOption[];
}

/** The value each key renders with on the item the fields edit. The host asks
 * the cascade, because an item can read a key its own way (a table cell's
 * `verticalAlign`, a character grid's size). */
export interface ItemValues {
  readonly effective: (key: string) => EffectiveValue;
  /** Opens the part of the document settings that edits a value's source.
   * Without it a field only names the source. */
  readonly onSource?: (section: DefaultsSection) => void;
}

/** What the `?` of a row says. */
export interface RowHelp {
  readonly title: string;
  readonly body: string;
}

/** What the host knows about the surface, for every field in it. */
export interface SchemaContext {
  /** The catalog shape whose keys the fields are (`Style`, `Item.list`): the same
   * key can have another name and another step in another shape. */
  readonly shape: string;
  /** What an unset field shows. `blank`: nothing, and a select's unset row
   * reads 「（既定）」 — a named style is a fragment, so a value shown there
   * would read as "becomes this". `initial`: the catalog's initial value, as
   * a placeholder and in the unset row's 「…（未設定）」. `ItemValues`: the
   * value the item renders with, drawn the same way, and where it comes from. */
  readonly unset: 'blank' | 'initial' | ItemValues;
  /** The engine's capability keys; `undefined` = all (see `hasCapability`). */
  readonly capabilities?: readonly string[];
  readonly refs?: RefOptions;
  /** The step of the canvas grid in pt, for the ▲▼ of the keys that move by it
   * (`steps.ts`). */
  readonly gridStep?: number;
  /** The `?` of a key's row; `undefined` for a row without one. */
  readonly help?: (key: string) => RowHelp | undefined;
  /** What an empty length, number or name of `key` shows where there is no value to
   * show (`keyWords.ts`). It is not a value: no note says it, and the ▲▼ do not
   * start from it. */
  readonly emptyWord?: (key: string) => string | undefined;
  /** The words for a value of the choice `key`, where the place reads it another way
   * than its shape says (the alignment of a vertical line of manuscript paper). */
  readonly wording?: Wording;
  /** What is said under the value of a `key` that is listed only to be seen and
   * removed, where it is more than that it has no effect here. */
  readonly removableNote?: (key: string) => string | undefined;
}

/** What a control draws: an input's text, a select's option, a decoration, a
 * tick. Always a primitive, so two displays compare with `===`. */
export type Shown = string | boolean;

/** What one control is handed: the display of the object's own value
 * (`undefined` when unset), and where to report the display the author
 * left it in. The row encodes that display and writes only a change; it also
 * draws the label, so a control draws none. */
export interface WidgetProps {
  readonly field: CatalogField;
  /** The field's name, for a button inside the control. */
  readonly label: string;
  /** The id the control takes in an `input` row, which the row's label points
   * at. */
  readonly controlId: string;
  /** The id of the row's note, for the control of an `input` row. */
  readonly describedBy: string | undefined;
  readonly shown: Shown | undefined;
  /** What the field shows without the key, for the control to draw while
   * `shown` is `undefined`: a placeholder, a name in a select's unset row, a
   * box's state. `undefined` where there is nothing to show. */
  readonly unset: Shown | undefined;
  /** The value without the key is one for each side of a box: `unset` is
   * `undefined`, but the control neither says "not set" nor steps from there. */
  readonly bySide?: true;
  readonly context: SchemaContext;
  readonly onShown: (next: Shown) => void;
}

/** A control, how its row holds it, the codec between the wire value and what it
 * draws (the widget's whole knowledge of the wire), and the words of what it draws. */
export interface Widget {
  /** What the row's label names: one `input`, or a `group` (two checkboxes, a
   * colour swatch). */
  readonly row: PanelRowProps['kind'];
  /** Whether the control goes below the label, at full width: a picker, whose
   * open list is as wide as its input. */
  readonly wide?: boolean;
  /** Set for a control that has no unset state of its own, a checkbox: the
   * display it draws where the key has no value to show. Leaving
   * such a control as it would be without the key removes the key. */
  readonly drawsUnsetAs?: Shown;
  /** Set for a control that shows the unset value as a placeholder. */
  readonly placeholder?: boolean;
  /** The display a present wire value draws as; `null` where the control has
   * none. */
  readonly decode: (value: unknown) => Shown | null;
  /** The wire value a display authors: `undefined` for the unset display
   * (removes the key), `null` for an entry the control refuses. */
  readonly encode: (shown: Shown, field: CatalogField) => SnippetValue | undefined | null;
  /** What `shown` is in the panel's words, where the value is said without the
   * control: the row of a key without effect, a closed section. Only asked for a
   * value the control can show (`valueWords`). */
  readonly words: (
    shown: Shown,
    field: CatalogField,
    t: Translate,
    context: Pick<SchemaContext, 'shape' | 'wording'>,
  ) => string;
  readonly Control: (props: WidgetProps) => ReactNode;
}
