// What a table's parts show for a key they do not set: the header row, the body
// row, a column, a row condition and a header group, over the layers the engine
// gives each.

import type { ReadFn } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import type { StylePart } from '../panel/schema/styleTarget';
import { valueInEffect } from '../panel/valueInEffect';
import { cascadeAt } from '../testkit/cascade';
import { effectiveValueIn } from './effective';

const TABLE = 'sections.body.items[0]';
const RULE = `${TABLE}.row.conditionalStyles[0]`;
const FLOOR = { textAlign: 'left', color: '#000000', fontWeight: 'normal' };

/** A `read` over one document literal, resolving ANY structural path the way the
 * real `Editor.read` does — a stub answering only the table path would make
 * every column's cascade read as empty, which is a fixture limitation rather
 * than behaviour. */
function reader(doc: Record<string, unknown>): ReadFn {
  return (path: string) => {
    let cursor: unknown = doc;
    for (const step of path.split(/[.[\]]/).filter((s) => s !== '')) {
      if (typeof cursor !== 'object' || cursor === null) {
        return undefined;
      }
      cursor = (cursor as Record<string, unknown>)[step];
    }
    return cursor;
  };
}

function docWith(table: unknown, rest: Record<string, unknown> = {}): Record<string, unknown> {
  return { sections: { body: { items: [table] } }, ...rest };
}

/** The context of the style at `path`, or of the part of the node there. */
function contextAt(doc: Record<string, unknown>, path: string, part?: StylePart) {
  return cascadeAt(reader(doc), path, { floor: FLOOR }, part);
}

/** One band's effective value for `key`, the way the editor resolves it. */
function bandValue(doc: Record<string, unknown>, owner: 'header' | 'row', key: string) {
  return effectiveValueIn(contextAt(doc, TABLE, owner), key);
}

describe('the layers a band sits on', () => {
  it('takes the band as the place itself and the TABLE as a layer below it', () => {
    const doc = docWith({
      type: 'table',
      style: { color: '#123456' },
      row: { style: {} },
    });
    const ctx = contextAt(doc, TABLE, 'row');
    expect(ctx.layers.table).toEqual([{ style: { color: '#123456' }, styleNames: undefined }]);
    expect(effectiveValueIn(ctx, 'color')).toMatchObject({
      value: '#123456',
      own: '',
      origin: 'inherited',
    });
  });

  it('gives the header and body bands the SAME layers', () => {
    const doc = docWith({ type: 'table', style: { textAlign: 'center' } });
    expect(contextAt(doc, TABLE, 'header').layers).toEqual(contextAt(doc, TABLE, 'row').layers);
    expect(bandValue(doc, 'header', 'textAlign').value).toBe('center');
    expect(bandValue(doc, 'row', 'textAlign').value).toBe('center');
  });

  it("lets the band's own value beat the table's", () => {
    const doc = docWith({
      type: 'table',
      style: { textAlign: 'center' },
      header: { style: { textAlign: 'right' } },
    });
    expect(bandValue(doc, 'header', 'textAlign')).toMatchObject({
      value: 'right',
      own: 'right',
      origin: 'own',
    });
  });

  it("resolves a band's `styleNames` through the registry, beating the table", () => {
    const doc = docWith(
      {
        type: 'table',
        style: { color: '#111111' },
        row: { styleNames: ['emphasis'] },
      },
      { styles: { emphasis: { color: '#c00000' } } },
    );
    expect(bandValue(doc, 'row', 'color')).toMatchObject({
      value: '#c00000',
      origin: 'style',
      styleName: 'emphasis',
    });
  });

  it('falls to `defaults.style`, then to the engine floor', () => {
    const withDefaults = docWith({ type: 'table' }, { defaults: { style: { color: '#00aa00' } } });
    expect(bandValue(withDefaults, 'row', 'color')).toMatchObject({
      value: '#00aa00',
      origin: 'default',
    });
    expect(bandValue(docWith({ type: 'table' }), 'row', 'color')).toMatchObject({
      value: '#000000',
      origin: 'engine',
    });
  });

  it('resolves a COLUMN over its row band, then the table', () => {
    const doc = docWith({
      type: 'table',
      style: { textAlign: 'center' },
      row: { style: { textAlign: 'right' } },
      columns: [{ label: 'a' }],
    });
    const ctx = contextAt(doc, `${TABLE}.columns[0]`);
    expect(effectiveValueIn(ctx, 'textAlign')).toMatchObject({
      value: 'right',
      own: '',
      origin: 'inherited',
    });
  });

  // `ComputedStyle::base` resets the non-inherited properties, so a cell only
  // LOOKS like it carries the row band's fill: the row band paints beneath it.
  // The panel must not report paint order as a cascade.
  it('never resolves `backgroundColor` from an ancestor layer', () => {
    const doc = docWith({
      type: 'table',
      style: { backgroundColor: '#eeeeee' },
      row: { style: { backgroundColor: '#dddddd' } },
      columns: [{ label: 'a' }],
    });
    expect(bandValue(doc, 'header', 'backgroundColor')).toMatchObject({
      value: '',
      origin: 'unset',
    });
    const column = contextAt(doc, `${TABLE}.columns[0]`);
    expect(effectiveValueIn(column, 'backgroundColor')).toMatchObject({
      value: '',
      origin: 'unset',
    });
  });
});

describe('a hostile document degrades, never throws', () => {
  it.each([
    ['a string band', 'nope'],
    ['a sequence band', [1, 2]],
    ['a numeric band', 7],
    ['an absent band', undefined],
  ])('reads %s as an empty item', (_label, band) => {
    const doc = docWith({ type: 'table', row: band });
    expect(bandValue(doc, 'row', 'color')).toMatchObject({ own: '', origin: 'engine' });
  });

  it('reads a band whose `style` is a sequence as unset', () => {
    const doc = docWith({ type: 'table', row: { style: [1, 2] } });
    expect(bandValue(doc, 'row', 'textAlign')).toMatchObject({ own: '', origin: 'engine' });
  });

  // The shipped `display` policy: strings verbatim, NUMBERS stringified (a
  // `fontSize: 12` is legitimate wire), everything else unset. So a hostile
  // `fontWeight: 42` stays visible as `42` — visible and therefore clearable —
  // while a map reads as nothing at all.
  it('stringifies a numeric band property and reads a map one as unset', () => {
    const doc = docWith({ type: 'table', row: { style: { fontWeight: 42, color: {} } } });
    expect(bandValue(doc, 'row', 'fontWeight')).toMatchObject({ own: '42', origin: 'own' });
    expect(bandValue(doc, 'row', 'color')).toMatchObject({ own: '', origin: 'engine' });
  });

  // Registry names are attacker strings: the lookup is own-property-guarded, so
  // a band naming `__proto__` resolves to no style rather than to an inherited
  // object off `Object.prototype`.
  it.each(['__proto__', 'constructor', 'toString'])(
    'refuses the prototype-chain style name %s',
    (name) => {
      const doc = docWith({ type: 'table', row: { styleNames: [name] } }, { styles: {} });
      expect(bandValue(doc, 'row', 'color')).toMatchObject({
        value: '#000000',
        origin: 'engine',
        styleName: '',
      });
    },
  );

  it('contributes no layers for a column path that does not parse', () => {
    const doc = docWith({ type: 'table', style: { textAlign: 'right' } });
    const ctx = contextAt(doc, '');
    expect(ctx.layers.outer).toEqual([]);
    expect(effectiveValueIn(ctx, 'textAlign')).toMatchObject({ value: 'left', origin: 'engine' });
  });
});

describe('a rule is one more layer over the body band', () => {
  function ruleValue(rule: unknown, key: string) {
    const doc = docWith({
      type: 'table',
      style: { textAlign: 'center', color: '#111111' },
      row: { style: { fontWeight: 'bold', color: '#222222' }, conditionalStyles: [rule] },
    });
    return effectiveValueIn(contextAt(doc, RULE), key);
  }

  it('stacks the rule over the body band over the table', () => {
    // The band wins where it speaks…
    expect(ruleValue({}, 'color')).toMatchObject({ value: '#222222', origin: 'inherited' });
    // …and the table shows through where it does not.
    expect(ruleValue({}, 'textAlign')).toMatchObject({ value: 'center', origin: 'inherited' });
  });

  it("lets the rule's own value beat the band's", () => {
    expect(ruleValue({ style: { color: '#c00000' } }, 'color')).toMatchObject({
      value: '#c00000',
      origin: 'own',
    });
  });

  // Same call `toolbar/cascade` makes for a column: the zebra applies to every
  // other row, and one control shows one value.
  it('leaves `alternateStyle` out of the stack', () => {
    const zebra = docWith({
      type: 'table',
      row: { style: {}, alternateStyle: { fontWeight: 'bold' }, conditionalStyles: [{}] },
    });
    expect(effectiveValueIn(contextAt(zebra, RULE), 'fontWeight')).toMatchObject({
      value: 'normal',
      origin: 'engine',
    });
  });

  it('degrades a hostile rule entry to an empty item', () => {
    expect(ruleValue('nope', 'color')).toMatchObject({ value: '#222222', origin: 'inherited' });
    expect(ruleValue(7, 'color').own).toBe('');
  });
});

describe('vertical alignment: a cell falls back through the table layers', () => {
  const COLUMN = `${TABLE}.columns[0]`;
  const valign = (doc: Record<string, unknown>, path: string, part?: StylePart) =>
    effectiveValueIn(contextAt(doc, path, part), 'verticalAlign');
  /** A table in a `container` that authors `bottom` itself — which must never
   * reach a cell, since the walk stops at the table. */
  function nested(table: Record<string, unknown>, rest: Record<string, unknown> = {}) {
    return {
      sections: {
        body: {
          items: [{ type: 'container', style: { verticalAlign: 'bottom' }, items: [table] }],
        },
      },
      ...rest,
    };
  }
  const NESTED = 'sections.body.items[0].items[0]';

  it('gives a column the body band’s value, then the table’s', () => {
    const doc = docWith({
      type: 'table',
      style: { verticalAlign: 'bottom' },
      row: { style: { verticalAlign: 'top' } },
      columns: [{}],
    });
    expect(valign(doc, COLUMN)).toEqual({
      value: 'top',
      cascade: 'top',
      own: '',
      origin: 'inherited',
      styleName: '',
      cascadeOrigin: 'inherited',
      cascadeStyleName: '',
    });
    const bare = docWith({ type: 'table', style: { verticalAlign: 'bottom' }, columns: [{}] });
    expect(valign(bare, COLUMN).value).toBe('bottom');
  });

  it('keeps a layer’s own value, carrying what is below it as the cascade', () => {
    const doc = docWith({
      type: 'table',
      row: { style: { verticalAlign: 'top' } },
      columns: [{ style: { verticalAlign: 'middle' } }],
    });
    expect(valign(doc, COLUMN)).toEqual({
      value: 'middle',
      cascade: 'top',
      own: 'middle',
      origin: 'own',
      styleName: '',
      cascadeOrigin: 'inherited',
      cascadeStyleName: '',
    });
  });

  it('lets a layer’s named style beat the layers below it', () => {
    const doc = docWith(
      { type: 'table', style: { verticalAlign: 'bottom' }, row: { styleNames: ['up'] } },
      { styles: { up: { verticalAlign: 'top' } } },
    );
    expect(valign(doc, TABLE, 'row')).toMatchObject({
      value: 'top',
      origin: 'style',
      styleName: 'up',
    });
  });

  it('gives a band, a rule and a header group the layers the engine does', () => {
    const doc = docWith({
      type: 'table',
      style: { verticalAlign: 'bottom' },
      row: { style: { verticalAlign: 'top' }, conditionalStyles: [{}] },
      headerGroups: [{}],
    });
    // Both bands sit on the table; the header's own row is not the body's.
    expect(valign(doc, TABLE, 'header').value).toBe('bottom');
    // A rule sits on the body band first.
    expect(valign(doc, RULE).value).toBe('top');
    // A group sits on the table alone.
    expect(valign(doc, `${TABLE}.headerGroups[0]`).value).toBe('bottom');
    // A rule over a band that sets none falls through to the table.
    const bandless = docWith({
      type: 'table',
      style: { verticalAlign: 'bottom' },
      row: { conditionalStyles: [{}] },
    });
    expect(valign(bandless, RULE).value).toBe('bottom');
  });

  it('stops at the table — a container above it hands a cell nothing', () => {
    const doc = nested({ type: 'table', columns: [{}] });
    expect(valign(doc, `${NESTED}.columns[0]`)).toMatchObject({
      value: '',
      origin: 'unset',
    });
    // The table's OWN context has no table layer below it, so it walks nothing.
    expect(valign(doc, NESTED).value).toBe('');
  });
});

describe('what a rule takes of the body row’s own look', () => {
  const rule = (table: object, key: string) =>
    effectiveValueIn(contextAt(docWith({ type: 'table', ...table }), RULE), key);
  const conditionalStyles = [{}];

  it('is its opacity, and none of the table’s border', () => {
    const row = { style: { opacity: 0.5 }, conditionalStyles };
    expect(rule({ row }, 'opacity')).toMatchObject({ value: '0.5', origin: 'inherited' });
    expect(rule({ row, style: { borderWidth: 2 } }, 'borderWidth')).toMatchObject({
      value: '',
      origin: 'unset',
    });
  });

  it('is a border by side, which has no one value to show', () => {
    const row = { style: { borderWidth: { bottom: 1 } }, conditionalStyles };
    const width = rule({ row }, 'borderWidth');
    expect(width).toMatchObject({ value: '', origin: 'inherited' });
    expect(valueInEffect(width, '0')).toEqual({ value: '', source: { kind: 'container' } });
  });
});
