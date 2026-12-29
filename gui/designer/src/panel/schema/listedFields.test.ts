// What each hand-made surface's catalog section lists, against the committed
// catalog: the partition gate (every key the catalog gives a surface has
// exactly one control there — a row of its own, or the disclosure), with the
// keys each disclosure is known to list: one that leaves it fails here, and one
// the engine adds does not; and the capability filter (a gated key goes with its capability, an ungated host keeps all).

import { type CatalogSurface, surfaceKeys } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { defaultsStyleOwnedKeys } from '../DefaultsStyleFields';
import { listSourceOwnedKeys } from '../IterableSourceSection';
import { styleFormOwnedKeys } from '../StyleFormFields';
import { capableFields, listedFields } from './listedFields';

const SURFACES: readonly {
  readonly name: string;
  readonly surface: CatalogSurface;
  readonly owned: readonly string[];
  /** The keys it is known to list, in catalog order. */
  readonly listed: readonly string[];
}[] = [
  {
    name: 'the named-style form',
    surface: { kind: 'style' },
    owned: styleFormOwnedKeys(),
    listed: [
      'borderColor',
      'borderRadius',
      'borderStyle',
      'borderWidth',
      'hangingPunctuation',
      'letterSpacing',
      'lineBreak',
      'opacity',
      'overflow',
      'textCombineUpright',
      'textDecoration',
      'textOrientation',
      'textOverflow',
      'textSpacingTrim',
      'verticalAlign',
      'writingMode',
    ],
  },
  {
    name: 'the defaults.style section',
    surface: { kind: 'defaultsStyle' },
    owned: defaultsStyleOwnedKeys(),
    listed: [
      'lineBreak',
      'textSpacingTrim',
      'hangingPunctuation',
      'letterSpacing',
      'writingMode',
      'textOrientation',
      'textCombineUpright',
    ],
  },
  {
    name: 'the list content tab',
    surface: { kind: 'item', type: 'list' },
    owned: listSourceOwnedKeys(),
    listed: ['bindings', 'overflowText'],
  },
];

describe.each(SURFACES)('$name', ({ surface, owned, listed }) => {
  const keys = listedFields(surface, owned).map((field) => field.key);

  it('lists every catalog key its own rows do not edit, and no other', () => {
    expect(keys.filter((key) => owned.includes(key))).toEqual([]);
    expect([...owned, ...keys].sort()).toEqual([...surfaceKeys(surface)].sort());
    expect(new Set(owned).size).toBe(owned.length);
    expect(keys.filter((key) => listed.includes(key))).toEqual(listed);
  });
});

describe('capableFields', () => {
  const fields = listedFields({ kind: 'style' }, styleFormOwnedKeys());

  it('keeps every field for a host that gates nothing', () => {
    expect(capableFields(fields, undefined)).toEqual(fields);
  });

  it('drops a field whose capability the host lacks, keeps one it reports', () => {
    const kept = capableFields(fields, ['style.lineBreak', 'style.border']);
    expect(kept.map((field) => field.key).sort()).toEqual([
      'borderColor',
      'borderWidth',
      'lineBreak',
    ]);
  });

  it('keeps a field the catalog does not gate', () => {
    const ungated = listedFields({ kind: 'style' }, []).filter((f) => f.capability === undefined);
    expect(ungated.map((field) => field.key).sort()).toEqual([
      'color',
      'fontFamily',
      'fontSize',
      'lineHeight',
      'textAlign',
    ]);
    expect(capableFields(ungated, [])).toEqual(ungated);
  });
});
