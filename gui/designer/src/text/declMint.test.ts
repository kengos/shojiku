// Tests for declMint.ts — minting a fresh binding name (the whole-namespace
// taken set: declared + pending + other surfaces) and the chip-insert plan.
import { describe, expect, it } from 'vitest';
import { type InsertContext, mintDeclName, planReference } from './declMint';
import type { Declaration, PendingDecl } from './declModel';

function declared(entries: Record<string, Declaration>): ReadonlyMap<string, Declaration> {
  return new Map(Object.entries(entries));
}

function insertContext(over: Partial<InsertContext> = {}): InsertContext {
  return {
    scope: null,
    declared: new Map<string, Declaration>(),
    pending: [] as readonly PendingDecl[],
    text: '',
    offeredKeys: [] as readonly string[],
    otherNames: [] as readonly string[],
    ...over,
  };
}

describe('mintDeclName', () => {
  it('keeps the key itself when it already spells a free name', () => {
    expect(mintDeclName('order_code', new Set())).toEqual({
      name: 'order_code',
      wire: '{order_code}',
    });
  });

  it('strips the characters an interpolation name cannot carry', () => {
    // The hyphen is outside the engine's `[A-Za-z0-9_.]`, so the whole key
    // cannot be written as `{order-code}` — the stripped spelling can.
    expect(mintDeclName('order-code', new Set()).name).toBe('ordercode');
  });

  it('numbers the stem when the stripped spelling is taken', () => {
    expect(mintDeclName('order-code', new Set(['ordercode'])).name).toBe('ordercode1');
  });

  it('falls back to the default stem when the key strips to nothing', () => {
    expect(mintDeclName('品名', new Set())).toEqual({ name: 'f1', wire: '{f1}' });
  });

  it('walks past every taken stem number', () => {
    expect(mintDeclName('品名', new Set(['f1', 'f2'])).name).toBe('f3');
  });

  it('never opens an invented name with a digit or a dot', () => {
    // `1`/`.5` would resolve as a non-string scalar once the name becomes a
    // YAML map key, so a name we invent starts with a letter or underscore.
    expect(mintDeclName('項目1', new Set()).name).toBe('f1');
    expect(mintDeclName('.5割', new Set()).name).toBe('f1');
  });

  it('treats prototype-shaped names as ordinary taken strings', () => {
    // The taken set is a real Set, so `__proto__` neither walks a prototype
    // nor silently reads as free.
    expect(mintDeclName('__proto__', new Set(['__proto__'])).name).toBe('__proto__1');
    expect(mintDeclName('constructor!', new Set()).name).toBe('constructor');
  });

  it('drops an astral character whole', () => {
    expect(mintDeclName('a😀b', new Set()).name).toBe('ab');
  });
});

describe('planReference', () => {
  it('writes no declaration when the bare grammar already says it', () => {
    expect(planReference({ key: 'total', scope: null }, insertContext())).toEqual({
      wire: '{total}',
      name: 'total',
      decl: null,
    });
  });

  it('declares a key the interpolation charset cannot spell', () => {
    const plan = planReference(
      { key: '品名', scope: null },
      insertContext({ offeredKeys: ['品名'] }),
    );
    expect(plan).toEqual({
      wire: '{f1}',
      name: 'f1',
      decl: { name: 'f1', key: '品名', scope: null },
    });
  });

  it('declares a document-scope pick made inside a row scope', () => {
    const plan = planReference(
      { key: 'store_name', scope: 'document' },
      insertContext({ scope: 'items', offeredKeys: ['store_name'] }),
    );
    expect(plan.decl).toEqual({ name: 'store_name1', key: 'store_name', scope: 'document' });
    expect(plan.wire).toBe('{store_name1}');
  });

  it('leaves a document-scope pick bare outside a row scope', () => {
    // `scope: document` is inert there, so the declaration would say nothing.
    expect(
      planReference({ key: 'store_name', scope: 'document' }, insertContext()).decl,
    ).toBeNull();
  });

  it('reuses a declaration that already means exactly this', () => {
    const ctx = insertContext({
      scope: 'items',
      declared: declared({ shop: { key: 'store_name', scope: 'document' } }),
    });
    expect(planReference({ key: 'store_name', scope: 'document' }, ctx)).toEqual({
      wire: '{shop}',
      name: 'shop',
      decl: null,
    });
  });

  it('reuses a name staged earlier in the same session', () => {
    const ctx = insertContext({
      pending: [{ name: 'f1', key: '品名', scope: null }],
    });
    expect(planReference({ key: '品名', scope: null }, ctx)).toEqual({
      wire: '{f1}',
      name: 'f1',
      decl: null,
    });
  });

  it('mints past a declaration whose name could never be referenced', () => {
    // The engine reports such a name as `invalid_binding_name`; writing
    // `{品 名}` would print literal braces, so a fresh name is the repair.
    const ctx = insertContext({ declared: declared({ '品 名': { key: '品名', scope: null } }) });
    expect(planReference({ key: '品名', scope: null }, ctx).decl).toEqual({
      name: 'f1',
      key: '品名',
      scope: null,
    });
  });

  it('mints past a declaration for a different key or scope', () => {
    const ctx = insertContext({
      scope: 'items',
      declared: declared({ shop: { key: 'store_name', scope: null } }),
      offeredKeys: ['store_name'],
    });
    expect(planReference({ key: 'store_name', scope: 'document' }, ctx).decl).toEqual({
      name: 'store_name1',
      key: 'store_name',
      scope: 'document',
    });
  });

  it('never mints a name another surface of the item already interpolates', () => {
    // One declaration map serves the item's `text:`, its `link.url` AND its
    // spans, so minting `f1` here would silently redirect a `{f1}` in the URL
    // to this field.
    const ctx = insertContext({ otherNames: ['f1', 'f2'] });
    expect(planReference({ key: '品名', scope: null }, ctx).decl?.name).toBe('f3');
  });

  it('never shadows a name the text, the offered fields or a staged pick own', () => {
    const ctx = insertContext({
      declared: declared({ f1: { key: 'other', scope: null } }),
      pending: [{ name: 'f2', key: 'other2', scope: null }],
      text: '{f3}',
      offeredKeys: ['f4'],
    });
    expect(planReference({ key: '品名', scope: null }, ctx).decl?.name).toBe('f5');
  });

  it('reads a name through its declaration, staged or not', () => {
    const other: Declaration = { key: 'other', scope: null };
    const minted = { wire: '{total1}', decl: { name: 'total1', key: 'total', scope: null } };
    for (const ctx of [
      insertContext({ declared: declared({ total: other }) }),
      insertContext({ pending: [{ name: 'total', ...other }] }),
      insertContext({ declared: new Map([['total', null]]) }),
    ]) {
      expect(planReference({ key: 'total', scope: null }, ctx)).toMatchObject(minted);
    }
    const own = { key: 'total', scope: 'document', format: 'name', placeholder: '-' } as const;
    const ctx = insertContext({ declared: declared({ total: own }) });
    expect(planReference({ key: 'total', scope: null }, ctx)).toEqual({
      wire: '{total}',
      name: 'total',
      decl: null,
    });
  });

  it('compares a format and a placeholder only when they are given', () => {
    const decl: Declaration = { key: '品名', scope: null, format: '締め日', placeholder: '-' };
    const ctx = insertContext({ declared: declared({ f1: decl }) });
    const wire = (over: { format?: string | null; placeholder?: string | null }) =>
      planReference({ key: '品名', scope: null, ...over }, ctx).wire;
    expect(wire({})).toBe('{f1}');
    expect(wire({ format: '締め日', placeholder: '-' })).toBe('{f1}');
    expect(wire({ format: 'symbol' })).toBe('{f1:symbol}');
    expect(wire({ format: null })).toBe('{f2}');
    expect(wire({ placeholder: null })).toBe('{f2}');
    expect(wire({ placeholder: '' })).toBe('{f2}');
  });
});
