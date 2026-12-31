/**
 * The `limits` setting, as the options document a render hands the engine.
 *
 * A calculation over the configured value. The keys and the ranges are the
 * engine's: it knows which limits it has, and its message for a wrong one is
 * what the application sees, at the first render.
 */

import { UsageError } from './errors.js';

/**
 * The options document as UTF-8 bytes, or null when nothing is set.
 *
 * Written once, when the client is built, so an object changed afterwards
 * changes no client.
 */
export function renderOptions(configured: unknown): Buffer | null {
  if (configured === null || configured === undefined) {
    return null;
  }
  if (!isPlainObject(configured)) {
    throw new UsageError('`limits` must be a plain object, such as { maxPages: 1000 }');
  }

  const limits = Object.entries(configured);
  return limits.length === 0 ? null : Buffer.from(document(limits), 'utf8');
}

/**
 * Written pair by pair, because `JSON.stringify` leaves out a key whose value
 * is `undefined`. As `null` it reaches the engine, which refuses it: a limit
 * nobody meant to leave out does not quietly become the default.
 */
function document(limits: [string, unknown][]): string {
  try {
    const pairs = limits.map(
      ([key, value]) => `${JSON.stringify(key)}:${JSON.stringify(value) ?? 'null'}`,
    );
    return `{"limits":{${pairs.join(',')}}}`;
  } catch (error) {
    throw new UsageError(`\`limits\` could not be serialized as UTF-8 JSON: ${error}`);
  }
}

/** A `Map` or a class instance has no entries to read, and would set nothing. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === null || Object.getPrototypeOf(prototype) === null;
}
