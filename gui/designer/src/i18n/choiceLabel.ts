// The wording for one value of an engine choice.

/** The wording at `<prefix>.<value>`, or the value's own spelling when no
 * language carries one: the lists come from the engine's key catalog, so a
 * value can arrive before its translation, and `t` would otherwise show the
 * message key. */
export function choiceLabel(t: (key: string) => string, prefix: string, value: string): string {
  const key = `${prefix}.${value}`;
  const text = t(key);
  return text === key ? value : text;
}
