// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { isRadiusSteppable, radiusOps, radiusStepOps, readRadius } from './borderRadius';

describe('borderRadius: cascade, authored form, and minimal writes', () => {
  const read = (doc: Record<string, unknown>) => (path: string) =>
    path === 'styles' ? doc.styles : doc.item;

  it('reads an own radius in its AUTHORED form', () => {
    const pt = readRadius(read({ item: { style: { borderRadius: 6 } } }), 'x');
    expect(pt).toMatchObject({ effective: '6', origin: 'own', ownPresent: true });
    const pct = readRadius(read({ item: { style: { borderRadius: '50%' } } }), 'x');
    expect(pct).toMatchObject({ effective: '50%', origin: 'own' });
  });

  it('returns the unset view when the read throws', () => {
    const throwing = () => {
      throw new Error('alias bomb');
    };
    expect(readRadius(throwing, 'x')).toEqual({
      effective: '',
      origin: 'unset',
      styleName: '',
      ownPresent: false,
    });
  });

  it('falls back to a named style, reporting where it came from', () => {
    const view = readRadius(
      read({
        item: { styleNames: ['card'] },
        styles: { card: { borderRadius: '4mm' } },
      }),
      'x',
    );
    expect(view).toEqual({
      effective: '4mm',
      origin: 'style',
      styleName: 'card',
      ownPresent: false,
    });
  });

  it('takes the named style’s under an own key with nothing after it, and can clear it', () => {
    const item = { styleNames: ['card'], style: { borderRadius: null } };
    const view = readRadius(read({ item, styles: { card: { borderRadius: 4 } } }), 'x');
    expect(view).toEqual({ effective: '4', origin: 'style', styleName: 'card', ownPresent: false });
    expect(radiusOps('x', view, '')).toEqual([
      { op: 'setScalar', path: 'x', keys: ['style', 'borderRadius'], value: 0 },
    ]);
  });

  it('reads a hostile in-memory value as unset rather than crashing', () => {
    for (const bad of [{ top: 4 }, true, [4], Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(readRadius(read({ item: { style: { borderRadius: bad } } }), 'x').effective).toBe('');
    }
    expect(readRadius(read({ item: {} }), 'x')).toMatchObject({ origin: 'unset', effective: '' });
  });

  it('writes nothing when the committed text matches the CASCADE-effective value', () => {
    // The touched-keys invariant across the cascade: re-committing a radius
    // that a named style supplies must not author an own copy of it.
    const view = readRadius(
      read({ item: { styleNames: ['card'] }, styles: { card: { borderRadius: '50%' } } }),
      'x',
    );
    expect(radiusOps('x', view, '50%')).toEqual([]);
    expect(radiusOps('x', view, ' 50% ')).toEqual([]);
  });

  it('authors a bare numeral as a NUMBER and anything else verbatim', () => {
    const unset = readRadius(read({ item: {} }), 'x');
    expect(radiusOps('x', unset, '6')).toEqual([
      { op: 'setScalar', path: 'x', keys: ['style', 'borderRadius'], value: 6 },
    ]);
    expect(radiusOps('x', unset, '50%')).toEqual([
      { op: 'setScalar', path: 'x', keys: ['style', 'borderRadius'], value: '50%' },
    ]);
  });

  it.each(['abc', '-1', '-5%', '1000001', '4px'])('writes nothing for %s', (typed) => {
    const own = readRadius(read({ item: { style: { borderRadius: 8 } } }), 'x');
    expect(radiusOps('x', own, typed)).toEqual([]);
  });

  it('clearing a style-supplied radius authors an explicit 0 to override it', () => {
    // removeKey would revert to the style's rounding, so the field would
    // snap back to the value the user just cleared.
    const view = readRadius(
      read({ item: { styleNames: ['card'] }, styles: { card: { borderRadius: 8 } } }),
      'x',
    );
    expect(radiusOps('x', view, '')).toEqual([
      { op: 'setScalar', path: 'x', keys: ['style', 'borderRadius'], value: 0 },
    ]);
  });

  it('clears an own radius but leaves an unset one alone', () => {
    const own = readRadius(read({ item: { style: { borderRadius: 8 } } }), 'x');
    expect(radiusOps('x', own, '')).toEqual([
      { op: 'removeKey', path: 'x', keys: ['style', 'borderRadius'] },
    ]);
    const unset = readRadius(read({ item: {} }), 'x');
    expect(radiusOps('x', unset, '')).toEqual([]);
  });
});

describe('borderRadius: which values the ▲▼ can move', () => {
  it('steps an empty field and a bare numeral, spaces around it or not', () => {
    expect(isRadiusSteppable('')).toBe(true);
    expect(isRadiusSteppable('12')).toBe(true);
    expect(isRadiusSteppable(' 4 ')).toBe(true);
    expect(isRadiusSteppable('-1.5')).toBe(true);
  });

  it('leaves a value with anything else in it alone', () => {
    expect(isRadiusSteppable('x4')).toBe(false);
    expect(isRadiusSteppable('4mm')).toBe(false);
    expect(isRadiusSteppable('50%')).toBe(false);
  });
});

describe('borderRadius: what one ▲▼ click writes', () => {
  /** What the click leaves in the document over an own radius; `[]` for none. */
  const step = (own: unknown, dir: 1 | -1) => {
    const item = own === undefined ? {} : { style: { borderRadius: own } };
    const view = readRadius((path) => (path === 'styles' ? undefined : item), 'x');
    return radiusStepOps('x', view, dir);
  };
  const written = (value: number) => [
    { op: 'setScalar', path: 'x', keys: ['style', 'borderRadius'], value },
  ];

  it('keeps the decimals the radius was typed with', () => {
    expect(step(2.25, 1)).toEqual(written(3.25));
    expect(step('4.0625', -1)).toEqual(written(3.0625));
    expect(step(2.2, -1)).toEqual(written(1.2));
  });

  it('starts an empty field at 0 and stops at 0', () => {
    expect(step(undefined, 1)).toEqual(written(1));
    expect(step(undefined, -1)).toEqual(written(0));
    expect(step(0.5, -1)).toEqual(written(0));
    expect(step(0, -1)).toEqual([]);
  });

  it('writes a number, never text with an exponent, from just above a whole point', () => {
    expect(step(1.0000000000000002, -1)).toEqual(written(0));
    expect(step(1.0000001, -1)).toEqual(written(0));
    expect(step(1.000001, -1)).toEqual(written(0.000001));
  });

  it('starts a value past the range at its end', () => {
    expect(step(2000000, -1)).toEqual(written(999999));
    expect(step(1000000, 1)).toEqual([]);
    expect(step(-5, 1)).toEqual(written(1));
  });

  it('writes nothing where the step cannot move the value', () => {
    expect(step(1e17, 1)).toEqual([]);
    expect(step('1000000000000000000000', 1)).toEqual([]);
    expect(step('4mm', 1)).toEqual([]);
  });
});
