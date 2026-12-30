// Runs one row over the entries every row is given, and says what each leaves in
// the row's document.

import { Editor, parsePath } from '@shojiku/designer-core';
import { drive, type Outcome } from './drive';
import type { Entry, Place } from './entry';

export const TYPED = [
  '',
  'abc',
  '0',
  '-1',
  '4',
  '4mm',
  '50%',
  '2em',
  '0em',
  '-2em',
  '-5%',
  'auto',
  '20000',
  '2000000',
] as const;

/** A ▲▼ click, and the value it starts at (`''` = the key is unset). */
export const STEPPED = [
  { from: '', dir: 1 },
  { from: '4', dir: 1 },
  { from: '0.5', dir: -1 },
  { from: '12', dir: -1 },
  { from: '4.0625', dir: 1 },
  { from: '4.25mm', dir: 1 },
] as const;

/** The cell of a state the field is never in. */
const ABSENT = 'n/a';

const NUMERAL = /^[+-]?[\d.]+$/;

/** The document's value `text` spells: a number where it is a numeral. */
function scalar(text: string): string | number {
  return NUMERAL.test(text) ? Number(text) : text;
}

type Step = string | number;

/** The steps from the document's root to `place`. */
function stepsTo({ path, keys }: Place): readonly Step[] {
  const segments = path === undefined ? [] : parsePath(path);
  return [
    ...segments.map((segment) => (segment.kind === 'key' ? segment.key : segment.index)),
    ...keys,
  ];
}

/** The document as plain values. */
function valuesOf(editor: Editor): unknown {
  const top = [...editor.text().matchAll(/^(\w+):/gm)].map(([, key]) => key);
  return Object.fromEntries(top.map((key) => [key, structuredClone(editor.read(key))]));
}

function valueAt(document: unknown, steps: readonly Step[]): unknown {
  return steps.reduce<unknown>(
    (node, step) => (node as Record<Step, unknown> | undefined)?.[step],
    document,
  );
}

/** `document` without the value at `steps` and without the maps that leaves
 * empty: everything else a click could have moved. */
function without(document: unknown, steps: readonly Step[]): unknown {
  const [step, ...rest] = steps;
  if (typeof document !== 'object' || document === null) {
    return document;
  }
  const kept = Object.entries(document).flatMap(([key, value]) => {
    if (key !== String(step)) {
      return [[key, value]];
    }
    const left = rest.length === 0 ? undefined : without(value, rest);
    const empty = left === undefined || JSON.stringify(left) === '{}';
    return empty ? [] : [[key, left]];
  });
  return Object.fromEntries(kept);
}

/** The entry's document with `held` at its place (`''` = the field shows no
 * value); an entry of a list is there already. */
function documentWith({ document, unsetDocument, at, key }: Entry, held: string): Editor {
  const editor = Editor.create(held === '' ? (unsetDocument ?? document) : document);
  if (held !== '' && at.keys.length > 0) {
    const result = editor.apply({ op: 'setScalar', ...at, value: scalar(held) });
    if (!result.ok) {
      throw new Error(`${key}: the document takes no ${held}`);
    }
  }
  return editor;
}

function spelled(value: unknown, before: unknown): string {
  if (value === undefined) {
    return before === undefined ? '' : 'del';
  }
  return typeof value === 'string' && NUMERAL.test(value) ? `"${value}"` : String(value);
}

/** The cell of one outcome, on the document it started from. */
function cell({ at }: Entry, editor: Editor, outcome: Outcome): string {
  if (outcome === null) {
    return '--';
  }
  if (outcome === 'absent') {
    return ABSENT;
  }
  const steps = stepsTo(at);
  const before = valuesOf(editor);
  const after = valuesOf(Editor.create(outcome.text));
  const same = JSON.stringify(without(after, steps)) === JSON.stringify(without(before, steps));
  return `${spelled(valueAt(after, steps), valueAt(before, steps))}${same ? '' : '+'}`;
}

/** The value a typed entry replaces in the entry's document, as the document
 * spells it; `undefined` where there is none (a new entry of a list). */
export function replacedIn(entry: Entry): unknown {
  return valueAt(valuesOf(documentWith(entry, entry.held ?? '7')), stepsTo(entry.at));
}

/** What each entry leaves in the document, typed ones first. A field with no
 * ▲▼ in any state has the typed ones only. */
export function resultsOf(entry: Entry): readonly string[] {
  const holdsValue = entry.gesture?.holdsValue === true;
  const acts = [
    ...TYPED.map((type) => ({ act: { type }, held: entry.held ?? '7' })),
    ...STEPPED.map((act) => ({ act, held: holdsValue ? '' : act.from })),
  ];
  const starts = acts.map(({ act, held }) => ({ act, editor: documentWith(entry, held) }));
  const outcomes = drive(
    entry,
    starts.map(({ act, editor }) => ({ act, text: editor.text() })),
  );
  const cells = outcomes.map((outcome, at) => cell(entry, starts[at].editor, outcome));
  const typed = cells.slice(0, TYPED.length);
  return cells.slice(TYPED.length).every((each) => each === ABSENT) ? typed : cells;
}
