import { Editor, type FieldBounds } from '@shojiku/designer-core';
import { describe, expect, it, vi } from 'vitest';
import {
  applyPanelBatch,
  applyPanelOp,
  bindingKeyOp,
  bindingPickOps,
  formatOp,
  keyLengthOp,
  lengthOp,
  numberOp,
  placeholderOp,
  plainTextOp,
  stepNumeral,
  stepValueOp,
} from './model';
import { styleNamesOp, toggleStyleName } from './styleNamesOps';

describe('stepValueOp', () => {
  it('steps a length value and authors it (unit preserved)', () => {
    expect(stepValueOp('p', ['box', 'x'], '8mm', 1, 8, 'length')).toEqual({
      op: 'setScalar',
      path: 'p',
      keys: ['box', 'x'],
      value: '10.8mm',
    });
  });

  it('steps a bare number as a number', () => {
    expect(stepValueOp('p', ['box', 'x'], '12', -1, 8, 'length')).toEqual({
      op: 'setScalar',
      path: 'p',
      keys: ['box', 'x'],
      value: 4,
    });
  });

  it('steps a number-kind ratio via numberOp', () => {
    expect(stepValueOp('p', ['style', 'lineHeight'], '1.4', 1, 0.1, 'number')).toEqual({
      op: 'setScalar',
      path: 'p',
      keys: ['style', 'lineHeight'],
      value: 1.5,
    });
  });

  it('dispatches nothing for an unsteppable value', () => {
    expect(stepValueOp('p', ['box', 'w'], '50%', 1, 8, 'length')).toBeNull();
  });

  it('dispatches nothing when the step overflows to non-finite', () => {
    expect(stepValueOp('p', ['box', 'x'], '1', 1, 1e308, 'length')).toBeNull();
    const huge = '1000000000000000000000000000000';
    expect(stepValueOp('p', ['box', 'x'], huge, 1, 1, 'length')).toBeNull();
  });

  it('dispatches nothing for a step out of the range', () => {
    const size = (current: string, dir: 1 | -1, bounds: FieldBounds) =>
      stepValueOp('p', ['style', 'fontSize'], current, dir, 1, 'length', bounds);
    const bounds = { exclusiveMinimum: 0, maximum: 10 };
    expect(size('1', -1, bounds)).toBeNull();
    expect(size('10', 1, bounds)).toBeNull();
    // 1.001 - 1 is above 0, and is written as 0.
    expect(size('1.001', -1, bounds)).toBeNull();
    expect(size('9', 1, bounds)).toMatchObject({ value: 10 });
    expect(size('1', -1, {})).toMatchObject({ value: 0 });
  });

  it('steps a value outside the range from the end it is past', () => {
    const size = (current: string, dir: 1 | -1) =>
      stepValueOp('p', ['style', 'fontSize'], current, dir, 1, 'length', {
        exclusiveMinimum: 0,
        maximum: 10,
      });
    expect(size('-5', 1)).toMatchObject({ value: 1 });
    expect(size('-5', -1)).toBeNull();
    expect(size('200', -1)).toMatchObject({ value: 9 });
    expect(size('200', 1)).toBeNull();
    // The range is in points, and 4mm is 11.3 pt.
    expect(size('4mm', -1)).toMatchObject({ value: 9 });
  });
});

describe('lengthOp', () => {
  it('authors a bare number as a number', () => {
    expect(lengthOp('p', ['box', 'x'], '12')).toEqual({
      op: 'setScalar',
      path: 'p',
      keys: ['box', 'x'],
      value: 12,
    });
  });

  it('authors a unit string as a string', () => {
    expect(lengthOp('p', ['box', 'w'], '50%')).toEqual({
      op: 'setScalar',
      path: 'p',
      keys: ['box', 'w'],
      value: '50%',
    });
  });

  it('clears the key on an empty value', () => {
    expect(lengthOp('p', ['box', 'x'], '  ')).toEqual({
      op: 'removeKey',
      path: 'p',
      keys: ['box', 'x'],
    });
  });
});

describe('numberOp', () => {
  it('authors a finite number', () => {
    expect(numberOp('p', ['style', 'lineHeight'], '1.5')).toEqual({
      op: 'setScalar',
      path: 'p',
      keys: ['style', 'lineHeight'],
      value: 1.5,
    });
  });

  it('clears the key on empty', () => {
    expect(numberOp('p', ['style', 'lineHeight'], '')).toEqual({
      op: 'removeKey',
      path: 'p',
      keys: ['style', 'lineHeight'],
    });
  });

  it('returns null for a non-numeric value (dispatch nothing)', () => {
    expect(numberOp('p', ['style', 'lineHeight'], 'abc')).toBeNull();
  });
});

describe('plainTextOp', () => {
  it('authors a string verbatim without numeric coercion', () => {
    expect(plainTextOp('p', ['text'], '12')).toEqual({
      op: 'setScalar',
      path: 'p',
      keys: ['text'],
      value: '12',
    });
  });

  it('clears the key on empty', () => {
    expect(plainTextOp('p', ['style', 'fontWeight'], '')).toEqual({
      op: 'removeKey',
      path: 'p',
      keys: ['style', 'fontWeight'],
    });
  });
});

describe('bindingKeyOp / formatOp', () => {
  it('keeps an empty data key as an empty-string value', () => {
    expect(bindingKeyOp('p', '')).toEqual({
      op: 'setScalar',
      path: 'p',
      keys: ['data', 'key'],
      value: '',
    });
  });

  it('sets a format name', () => {
    expect(formatOp('p', 'currency')).toEqual({
      op: 'setScalar',
      path: 'p',
      keys: ['data', 'format'],
      value: 'currency',
    });
  });

  it('clears the format on empty', () => {
    expect(formatOp('p', '')).toEqual({ op: 'removeKey', path: 'p', keys: ['data', 'format'] });
  });
});

describe('placeholderOp', () => {
  it('sets the blank-form placeholder', () => {
    expect(placeholderOp('p', '　年　月　日')).toEqual({
      op: 'setScalar',
      path: 'p',
      keys: ['data', 'placeholder'],
      value: '　年　月　日',
    });
  });

  it('clears the placeholder key on empty (only-touched-keys write)', () => {
    expect(placeholderOp('p', '')).toEqual({
      op: 'removeKey',
      path: 'p',
      keys: ['data', 'placeholder'],
    });
  });
});

describe('styleNames editing', () => {
  it('writes a non-empty list as setStrings', () => {
    expect(styleNamesOp('p', ['a', 'b'])).toEqual({
      op: 'setStrings',
      path: 'p',
      keys: ['styleNames'],
      values: ['a', 'b'],
    });
  });

  it('clears an empty selection', () => {
    expect(styleNamesOp('p', [])).toEqual({ op: 'removeKey', path: 'p', keys: ['styleNames'] });
  });

  it('writes a table band’s list under its own keys — bands are map keys, not paths', () => {
    expect(styleNamesOp('t', ['zebra'], ['row', 'alternateStyleNames'])).toEqual({
      op: 'setStrings',
      path: 't',
      keys: ['row', 'alternateStyleNames'],
      values: ['zebra'],
    });
    expect(styleNamesOp('t', [], ['header', 'styleNames'])).toEqual({
      op: 'removeKey',
      path: 't',
      keys: ['header', 'styleNames'],
    });
  });

  it('adds a name preserving order and dedupes', () => {
    expect(toggleStyleName(['a'], 'b', true)).toEqual(['a', 'b']);
    expect(toggleStyleName(['a', 'b'], 'b', true)).toEqual(['a', 'b']);
  });

  it('removes a name', () => {
    expect(toggleStyleName(['a', 'b'], 'a', false)).toEqual(['b']);
  });
});

describe('applyPanelOp', () => {
  it('applies a built op and drops a null one', () => {
    const apply = vi.fn();
    const op = { op: 'removeKey', path: undefined, keys: ['k'] } as const;
    applyPanelOp({ apply }, op);
    expect(apply).toHaveBeenCalledWith(op);
    applyPanelOp({ apply }, null);
    expect(apply).toHaveBeenCalledTimes(1);
  });
});

describe('applyPanelBatch', () => {
  it('applies the ops as one batch and drops a null and an empty one', () => {
    const applyAll = vi.fn();
    const ops = [{ op: 'removeKey', path: 'a', keys: ['k'] }] as const;
    applyPanelBatch({ applyAll }, null);
    applyPanelBatch({ applyAll }, []);
    expect(applyAll).not.toHaveBeenCalled();
    applyPanelBatch({ applyAll }, ops);
    expect(applyAll.mock.calls).toEqual([[ops]]);
  });
});

describe('bindingPickOps', () => {
  const PATH = 'sections.body.items[0].columns[0].cell.items[0]';
  const read = (node: unknown) => () => node;

  it('authors key AND scope for a document-scope pick', () => {
    expect(bindingPickOps(read({ type: 'text', data: { key: 'old' } }), PATH, 'order.code', true)) //
      .toEqual([
        { op: 'setScalar', path: PATH, keys: ['data', 'key'], value: 'order.code' },
        { op: 'setScalar', path: PATH, keys: ['data', 'scope'], value: 'document' },
      ]);
  });

  it('clears a PRESENT scope on a row-scope pick', () => {
    const node = { type: 'text', data: { key: 'order.code', scope: 'document' } };
    expect(bindingPickOps(read(node), PATH, 'name', false)).toEqual([
      { op: 'setScalar', path: PATH, keys: ['data', 'key'], value: 'name' },
      { op: 'removeKey', path: PATH, keys: ['data', 'scope'] },
    ]);
  });

  it('emits NO removeKey on a row pick when no scope is authored', () => {
    // `removeKey` on an absent key fails `key_not_found`, which would roll the
    // whole batch back — the key edit included.
    expect(bindingPickOps(read({ type: 'text', data: { key: 'x' } }), PATH, 'name', false)).toEqual(
      [{ op: 'setScalar', path: PATH, keys: ['data', 'key'], value: 'name' }],
    );
  });

  it('clears a scope key holding a HOSTILE value (removeKey succeeds on any value)', () => {
    const node = { type: 'text', data: { key: 'x', scope: { evil: true } } };
    expect(bindingPickOps(read(node), PATH, 'name', false)).toHaveLength(2);
  });

  it('treats an unreadable / non-map node as carrying no scope', () => {
    const throws = () => {
      throw new Error('gone');
    };
    expect(bindingPickOps(throws, PATH, 'name', false)).toHaveLength(1);
    expect(bindingPickOps(read(undefined), PATH, 'name', false)).toHaveLength(1);
    expect(bindingPickOps(read({ type: 'text' }), PATH, 'name', false)).toHaveLength(1);
    expect(bindingPickOps(read({ type: 'text', data: 'nope' }), PATH, 'name', false)).toHaveLength(
      1,
    );
  });

  it('never walks the prototype for the scope probe', () => {
    // `data` inherits a `scope` it does not own: the probe must miss, so no
    // `removeKey` is emitted for a key the document does not carry.
    const data = Object.create({ scope: 'document' }) as Record<string, unknown>;
    data.key = 'x';
    expect(bindingPickOps(read({ type: 'text', data }), PATH, 'name', false)).toHaveLength(1);
  });
});

describe('bindingPickOps — applied as ONE undo step', () => {
  const CELL = 'sections.body.items[0].columns[0].cell.items[0]';
  const SOURCE = [
    'sections:',
    '  body:',
    '    type: flow',
    '    items:',
    '      - type: table',
    '        data: { key: items }',
    '        columns:',
    '          - label: 品名',
    '            cell:',
    '              items:',
    '                - type: text',
    '                  data: { key: name }',
    '',
  ].join('\n');

  it('undo restores the key AND the scope together', () => {
    const session = Editor.create(SOURCE);
    // `Editor.read` is a method over private state, so it is handed over the
    // way the hook does it (`useEditor` wraps it in a bound callback).
    const read = (path: string) => session.read(path);
    expect(session.applyAll(bindingPickOps(read, CELL, 'order.code', true)).ok).toBe(true);
    expect(session.text()).toContain('scope: document');
    expect(session.text()).toContain('order.code');
    // ONE undo takes both back — a pick is one user action, not two.
    session.undo();
    expect(session.text()).toBe(SOURCE);

    // And the reverse direction: going back to a row field drops the scope
    // line, again in a single step.
    session.redo();
    expect(session.applyAll(bindingPickOps(read, CELL, 'name', false)).ok).toBe(true);
    expect(session.text()).not.toContain('scope:');
    expect(session.text()).toContain('key: name');
    session.undo();
    expect(session.text()).toContain('scope: document');
  });
});

describe('stepNumeral', () => {
  it('rounds at the larger number of decimals of the value and the step', () => {
    expect(stepNumeral('2', 0.5)).toBe('2.5');
    expect(stepNumeral('0.1', 0.2)).toBe('0.3');
    expect(stepNumeral('25.375', 1)).toBe('26.375');
    // 2.2 - 1 is 1.2000000000000002 in binary floating point.
    expect(stepNumeral('2.2', -1)).toBe('1.2');
    expect(stepNumeral('2.25', -0.5)).toBe('1.75');
  });

  it('answers null when the step cannot move the value', () => {
    expect(stepNumeral('100000000000000000', 0.5)).toBeNull();
    expect(stepNumeral('1000000000000000000000', 1)).toBeNull();
    expect(stepNumeral('1000000000000000000000', -1)).toBeNull();
  });

  it('answers null when the result is too large for plain digits', () => {
    expect(stepNumeral('999999999999999868928', 200000)).toBeNull();
  });

  it('never spells the result with an exponent', () => {
    expect(stepNumeral('1.0000000000000002', -1)).toBe('0');
    expect(stepNumeral('1.0000001', -1)).toBe('0');
    expect(stepNumeral('-1.0000001', 1)).toBe('0');
    expect(stepNumeral('1.000001', -1)).toBe('0.000001');
    expect(stepNumeral('-1.000001', 1)).toBe('-0.000001');
  });
});

describe('keyLengthOp', () => {
  const width = { shape: 'Column', key: 'width' };

  it('writes a length in the range and the units of the key, trimmed', () => {
    const at = { op: 'setScalar', path: 'p', keys: ['a', 'width'] };
    expect(keyLengthOp('p', ['a'], width, ' 40.0 ')).toEqual({ ...at, value: 40 });
    expect(keyLengthOp('p', ['a'], width, ' 4mm ')).toEqual({ ...at, value: '4mm' });
  });

  it('removes the key on an empty entry', () => {
    expect(keyLengthOp('p', [], width, ' ')).toEqual({
      op: 'removeKey',
      path: 'p',
      keys: ['width'],
    });
  });

  it('writes nothing for an entry the key refuses', () => {
    for (const raw of ['abc', '-1', '1000001', 'auto']) {
      expect(keyLengthOp('p', [], width, raw), raw).toBeNull();
    }
    // The units are the key's own: a letter spacing takes no percentage.
    expect(keyLengthOp('p', [], { shape: 'Style', key: 'letterSpacing' }, '5%')).toBeNull();
  });
});
