// A value read from a document is untrusted: it can be a map, a list, a scalar,
// or absent. Before reading keys off the value, call `isRecord` (is the value a
// map?) or `record` (the value when it is a map). `readRecord` reads the value
// at a path and calls `record` on it.

import type { ReadFn } from '@shojiku/designer-core';

/** Whether `value` is a map: an object that is not `null` and not an array. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** `value` itself when `isRecord(value)`, else `undefined`. */
export function record(value: unknown): Record<string, unknown> | undefined {
  return isRecord(value) ? value : undefined;
}

/** The map `read` returns for `path`, or `undefined` when it returns anything
 * else or throws (`read` refuses to materialize some documents, for example an
 * alias bomb). */
export function readRecord(read: ReadFn, path: string): Record<string, unknown> | undefined {
  try {
    return record(read(path));
  } catch {
    return undefined;
  }
}
