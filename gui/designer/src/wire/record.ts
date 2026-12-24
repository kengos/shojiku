// `record` narrows a value read from a document to a map. Such a value is
// untrusted: it can be a map, a list, a scalar, or absent. Call `record` before
// reading keys off the value.

/** `value` itself when it is a map (an object that is not `null` and not an
 * array), else `undefined`. */
export function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}
