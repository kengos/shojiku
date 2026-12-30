// Works one field of a screen as a person does: opens the screen over a
// document, goes to the field, and leaves an entry in it or clicks its ▲▼.
//
// Every act has a document of its own, and a screen opened anew: a field that
// holds its value itself would start from what the last act left. The property
// panel reads everything from the document, so there a row's acts share one
// screen, which is given the next document (opening it is most of the time).

import { cleanup, fireEvent, screen } from '@testing-library/react';
import type { Entry } from './entry';
import { openScreen, type Session } from './screens';

/** One entry typed into the field, or one click on its ▲ or ▼. `from` is the
 * value the click starts at (`''` = unset). */
export type Act = { readonly type: string } | { readonly dir: 1 | -1; readonly from: string };

/** An act and the document it is made on. */
export interface Visit {
  readonly text: string;
  readonly act: Act;
}

/** What the act did: the document after it, `null` where nothing was written,
 * or `absent` where the screen has no such field or button in that state. */
export type Outcome = { readonly text: string } | null | 'absent';

/** The button that carries on when a screen asks before it takes cells away. */
const CARRY_ON = 'Remove';

/** The button, tab or row called `name`; one that holds settings adds how many
 * are set (`More settings (1 set)`). */
function control(name: string): Element | undefined {
  const called = (text: string) => text.replace(/ \(\d+ set\)$/, '') === name;
  const named = [...screen.queryAllByText(called), ...screen.queryAllByLabelText(called)];
  return one(
    name,
    named.flatMap((each) => each.closest('button, [role="tab"]') ?? []),
  );
}

function field(name: string): HTMLInputElement | undefined {
  return one(name, screen.queryAllByLabelText<HTMLInputElement>(name, { selector: 'input' }));
}

/** The field's ▲ or ▼. The toolbar's say its name in lower case. */
function stepButton(name: string, dir: 1 | -1): HTMLButtonElement | undefined {
  const wanted = `${dir === 1 ? 'Increase' : 'Decrease'} ${name}`.toLowerCase();
  const called = (text: string) => text.toLowerCase() === wanted;
  return one(wanted, screen.queryAllByLabelText<HTMLButtonElement>(called, { selector: 'button' }));
}

/** The one thing called `name`; two would leave open which the row means. */
function one<Found extends Element>(name: string, found: readonly Found[]): Found | undefined {
  const [first, ...others] = new Set(found);
  if (others.length > 0) {
    throw new Error(`the screen shows more than one "${name}"`);
  }
  return first;
}

/** Presses the control called `name`; `false` where there is none. */
function press(name: string): boolean {
  const found = control(name);
  if (found !== undefined) {
    fireEvent.click(found);
  }
  return found !== undefined;
}

function type(input: HTMLInputElement, raw: string): void {
  fireEvent.change(input, { target: { value: raw } });
  fireEvent.blur(input);
}

/** The field, after the row's way to it; `undefined` where it is not shown. */
function goTo({ screen: shown, select = '', open = [], input }: Entry) {
  const way = shown === 'data' ? [select, ...open] : open;
  return way.every(press) ? field(input) : undefined;
}

/** Whether the click can be made: the value it starts at is in the field. */
function starts({ input, gesture }: Entry, from: string): boolean {
  const shown = field(input);
  if (shown === undefined || gesture?.holdsValue === undefined || from === '') {
    return shown !== undefined;
  }
  type(shown, from);
  return field(input)?.value === from;
}

/** Makes the act, unless the state has no such field or button (`absent`) or the
 * button is disabled (`off`). */
function perform(
  entry: Entry,
  shown: HTMLInputElement | undefined,
  act: Act,
): 'done' | 'off' | 'absent' {
  if ('type' in act) {
    if (shown === undefined) {
      throw new Error(`${entry.key} (${entry.field}): the screen shows no "${entry.input}"`);
    }
    if (shown.disabled || shown.readOnly) {
      throw new Error(`${entry.key} (${entry.field}): nothing can be typed into "${entry.input}"`);
    }
    type(shown, act.type);
    return 'done';
  }
  const button = starts(entry, act.from) ? stepButton(entry.input, act.dir) : undefined;
  if (button === undefined) {
    return 'absent';
  }
  if (button.disabled) {
    return 'off';
  }
  fireEvent.click(button);
  return 'done';
}

/** The row's field on a screen over `text`: on `last` where the row can stay on
 * it and the field is still shown there, else on a screen opened anew. */
function visit(entry: Entry, text: string, last: Session | undefined) {
  if (last?.reopen !== undefined && entry.screen === 'panel' && entry.gesture === undefined) {
    last.reopen(text);
    const shown = field(entry.input);
    if (shown !== undefined) {
      return { session: last, shown };
    }
  }
  cleanup();
  const session = openScreen(entry.screen, text, entry.select ?? '');
  return { session, shown: goTo(entry) };
}

function outcomeOf(
  entry: Entry,
  session: Session,
  shown: HTMLInputElement | undefined,
  act: Act,
): Outcome {
  const done = perform(entry, shown, act);
  if (done !== 'done') {
    return done === 'off' ? null : 'absent';
  }
  if (entry.gesture !== undefined && !press(entry.gesture.press)) {
    throw new Error(`${entry.key} (${entry.field}): no "${entry.gesture.press}" to press`);
  }
  if (screen.queryByRole('dialog') !== null && !press(CARRY_ON)) {
    throw new Error(
      `${entry.key} (${entry.field}): the screen asks, with no "${CARRY_ON}" to press`,
    );
  }
  if (session.refused !== undefined) {
    throw new Error(`${entry.key} (${entry.field}): ${JSON.stringify(session.refused)}`);
  }
  return session.edited ? { text: session.text } : null;
}

/** What each act on the row's field leaves of the document it is made on. */
export function drive(entry: Entry, visits: readonly Visit[]): readonly Outcome[] {
  let last: Session | undefined;
  try {
    return visits.map(({ text, act }) => {
      const { session, shown } = visit(entry, text, last);
      last = session;
      return outcomeOf(entry, session, shown, act);
    });
  } finally {
    cleanup();
  }
}
