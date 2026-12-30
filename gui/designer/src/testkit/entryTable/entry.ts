// One row of the entry table: a field that writes one numeric key, named by the
// document it is shown for, what is selected there and the name the screen gives
// it. A row calls no production function and reads no production table: what is
// written is what the screen writes (`drive.ts`).

import type { Screen } from './screens';

/** Where a value sits in the document. */
export interface Place {
  /** The node an op addresses; absent = the document's root. */
  readonly path?: string;
  /** The keys under it. None = the node itself, an entry of a list. */
  readonly keys: readonly string[];
}

/** What a field needs besides one entry or one click. */
export interface Gesture {
  /** The control pressed afterwards, which writes what the field holds. */
  readonly press: string;
  /** The field holds its value itself and never takes the document's (a border
   * pen): a ▲▼ click starts at a value typed into it, with the key unset. */
  readonly holdsValue?: true;
}

export interface Entry {
  /** The key as `numericKeys` spells it. */
  readonly key: string;
  /** Which field writes it, in the table's own words. */
  readonly field: string;
  readonly screen: Screen;
  /** A small document with everything the field needs, the key itself unset. */
  readonly document: string;
  /** The document in which the field shows no value, where taking the key out
   * of `document` is not that state (a box the wire takes only whole). */
  readonly unsetDocument?: string;
  /** What is selected: a path, or a data item's name. */
  readonly select?: string;
  /** The tabs, sections and rows pressed on the way to the field. */
  readonly open?: readonly string[];
  /** The field's name on the screen, in English. */
  readonly input: string;
  readonly at: Place;
  /** The value a typed entry replaces, where 7 is not one the field can hold. */
  readonly held?: string;
  readonly gesture?: Gesture;
}

/** The document of one item in a body where items sit at coordinates. */
export function itemDocument(item: string): string {
  return `sections:\n  body:\n    type: absolute\n    items:\n      - ${item}\n`;
}

/** The same item in the flow body. */
export function flowDocument(item: string): string {
  return `sections:\n  body:\n    type: flow\n    items:\n      - ${item}\n`;
}

/** Where both put the item. */
export const ITEM = 'sections.body.items[0]';
