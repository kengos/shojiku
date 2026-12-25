// The panel's sets of types with a text section against the engine's key catalog
// (`@shojiku/designer-core`'s reads of the committed `catalog.schema.json`), so
// a type the engine does not style text on fails here rather than shipping a
// control that changes nothing.
//
// The sets of types with a text section are held one way only: every type in
// them must be one the engine takes the text keys on. A `table` takes them too
// and is left out on purpose, as it edits its text in sections of its own.

import { itemStyleKeys } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { TEXT_INHERIT_TYPES, TEXT_SURFACE_TYPES } from './styleSurfaces';

const takes = (type: string, key: string) => itemStyleKeys(type).includes(key);

describe('the panel against the key catalog', () => {
  it('gives the text section only to types the engine takes the text keys on', () => {
    const offered: readonly (readonly [ReadonlySet<string>, readonly string[]])[] = [
      [TEXT_SURFACE_TYPES, ['fontSize', 'fontFamily', 'lineHeight', 'color', 'textAlign']],
      [TEXT_INHERIT_TYPES, ['fontSize', 'fontFamily', 'lineHeight', 'color', 'textAlign']],
    ];
    for (const [types, keys] of offered) {
      for (const type of types) {
        for (const key of keys) {
          expect(takes(type, key), `${type} ${key}`).toBe(true);
        }
      }
    }
  });
});
