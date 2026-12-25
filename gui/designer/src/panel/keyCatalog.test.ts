// The panel's hand-written engine facts against the engine's key catalog
// (`@shojiku/designer-core`'s reads of the committed `catalog.schema.json`).
// The catalog is the engine's own statement, generated from its fact tables, so
// a copy here that drifts from it reds HERE rather than shipping a control that
// changes nothing, or a default the page does not render.
//
// The two sets of types with a text section are held one way only: every type in
// them must be one the engine takes the text keys on. A `table` takes them too
// and is left out on purpose, as it edits its text in sections of its own.

import { itemStyleKeys, styleKeyFacts, styleKeys } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { effectiveValueIn } from '../toolbar/effective';
import { INHERITED_STYLE_FIELDS } from './defaultsModel';
import { ENGINE_STYLE_DEFAULTS } from './engineDefaults';
import { TEXT_INHERIT_TYPES, TEXT_SURFACE_TYPES } from './styleSurfaces';
import { TYPESETTING_KEYS } from './typesettingModel';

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

  it('floors an unset key to the value the engine starts it at', () => {
    for (const [key, value] of Object.entries(ENGINE_STYLE_DEFAULTS)) {
      expect(String(styleKeyFacts(key)?.initial), key).toBe(value);
    }
  });

  it('inherits exactly the keys the engine inherits', () => {
    // Behavioural: an ancestor's value reaches the item through the cascade
    // mirror exactly when the engine says the key inherits.
    for (const key of styleKeys()) {
      const ctx = {
        item: {},
        registry: {},
        defaults: {},
        ancestors: [{ style: { [key]: 'x' } }],
        floor: {},
      };
      const reached = effectiveValueIn(ctx, key).origin === 'inherited';
      expect(reached, key).toBe(styleKeyFacts(key)?.inherited);
    }
    for (const field of INHERITED_STYLE_FIELDS) {
      expect(styleKeyFacts(field.key)?.inherited, field.key).toBe(true);
    }
    for (const key of TYPESETTING_KEYS) {
      expect(styleKeyFacts(key)?.inherited, key).toBe(true);
    }
  });
});
