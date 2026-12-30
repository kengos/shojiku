// The wording for one value of an engine choice.

import type { MessageArgs } from './format';

/** The words at `key`, or `undefined` when no language carries them: `t` shows
 * the message key then. */
export function wordingAt(
  t: (key: string, args?: MessageArgs) => string,
  key: string,
  args?: MessageArgs,
): string | undefined {
  const text = t(key, args);
  return text === key ? undefined : text;
}

/** The wording at `<prefix>.<value>`, or the value's own spelling when no
 * language carries one: the lists come from the engine's key catalog, so a
 * value can arrive before its translation, and `t` would otherwise show the
 * message key. */
export function choiceLabel(t: (key: string) => string, prefix: string, value: string): string {
  return wordingAt(t, `${prefix}.${value}`) ?? value;
}
