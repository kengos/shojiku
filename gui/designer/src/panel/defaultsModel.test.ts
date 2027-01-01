import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CURRENCY_SUGGESTIONS, INHERITED_STYLE_FIELDS, readDefaultsView } from './defaultsModel';

describe('readDefaultsView', () => {
  it('reads a present defaults map (locale, currency, inherited style)', () => {
    const view = readDefaultsView({
      locale: 'ja-JP',
      currency: 'JPY',
      style: { fontSize: 12, fontFamily: 'biz-udp-gothic', lineHeight: 1.4 },
    });
    expect(view.locale).toBe('ja-JP');
    expect(view.currency).toBe('JPY');
    expect(view.style.fontSize).toBe('12');
    expect(view.style.fontFamily).toBe('biz-udp-gothic');
    expect(view.style.lineHeight).toBe('1.4');
    // An unset inherited field reads as empty; backgroundColor is not present.
    expect(view.style.color).toBe('');
    expect(view.style).not.toHaveProperty('backgroundColor');
  });

  it('reads an ABSENT defaults key as all-empty', () => {
    const view = readDefaultsView(undefined);
    expect(view.locale).toBe('');
    expect(view.currency).toBe('');
    expect(view.style.fontSize).toBe('');
  });

  it('reads a GARBAGE (non-map) defaults value as all-empty', () => {
    const view = readDefaultsView('not-a-map');
    expect(view.locale).toBe('');
    expect(view.currency).toBe('');
    // A garbage style value degrades the same way.
    expect(readDefaultsView({ style: 42 }).style.fontSize).toBe('');
  });
});

describe('INHERITED_STYLE_FIELDS (drift guard)', () => {
  it('is exactly the inherited subset of STYLE_FIELDS (backgroundColor excluded)', () => {
    expect(INHERITED_STYLE_FIELDS.map((f) => f.key)).toEqual([
      'fontSize',
      'fontFamily',
      'fontWeight',
      'fontStyle',
      'textAlign',
      'lineHeight',
      'color',
    ]);
    expect(INHERITED_STYLE_FIELDS.map((f) => f.key)).not.toContain('backgroundColor');
  });
});

describe('CURRENCY_SUGGESTIONS', () => {
  it('are all 3-letter uppercase ISO 4217 codes', () => {
    for (const code of CURRENCY_SUGGESTIONS) {
      expect(code).toMatch(/^[A-Z]{3}$/);
    }
  });
  it('are exactly the codes every shipped locale pack carries display data for', () => {
    const dirs = ['../../engine/formatter/src/lang/builtin', '../../packs/locale'];
    const packs = dirs.flatMap((dir) =>
      readdirSync(resolve(process.cwd(), dir))
        .filter((name) => /^[a-z]{2,3}-[a-z]{2}\.yml$/.test(name))
        .map((name) => readFileSync(resolve(process.cwd(), dir, name), 'utf8')),
    );
    // Positive control: the walk reached the two builtins and the five packs.
    expect(packs.length).toBe(7);
    const codesOf = (pack: string): Set<string> => {
      const block = pack.split(/^currency:\n/m)[1]?.split(/^\S/m)[0] ?? '';
      return new Set([...block.matchAll(/^ {2}([A-Z]{3}):$/gm)].map((m) => m[1]));
    };
    const sets = packs.map(codesOf);
    for (const set of sets) {
      expect(set.size).toBeGreaterThan(0);
    }
    const everywhere = [...sets[0]].filter((code) => sets.every((set) => set.has(code)));
    expect([...CURRENCY_SUGGESTIONS].sort()).toEqual(everywhere.sort());
    expect(CURRENCY_SUGGESTIONS[0]).toBe('JPY');
  });
});
