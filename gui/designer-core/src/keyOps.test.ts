// Tests for keyOps.ts — the five map-key ops (setScalar / setStrings /
// removeKey / renameKey / putValue), exercised through `applyOp` (the ONE
// public entry). The opTarget.ts resolution errors (path_not_found /
// not_a_map / key_not_found) and the opCreate.ts intermediate-map
// auto-creation legs these ops take are pinned here too.
import { describe, expect, it } from 'vitest';
import { itemTypes } from './catalog/defs';
import { parseTemplate } from './document';
import {
  applyOp,
  MAX_KEY_DEPTH,
  MAX_SNIPPET_DEPTH,
  MAX_SNIPPET_NODES,
  MAX_STRING_VALUES,
  type Op,
  type SnippetValue,
} from './ops';

// A realistic template with comments, nested maps, a flow-item sequence, and
// mixed flow/block styles — the round-trip subject. It is written in the
// `eemeli/yaml` canonical form (a fixed point of parse -> toString, e.g. the
// `[ heading ]` inner spacing the library emits), so an op that touches one key
// leaves every other byte identical.
const FIXTURE = [
  'version: 0.1.0',
  'name: receipt',
  '# Presentation defaults',
  'defaults:',
  '  locale: ja-JP',
  '  currency: JPY',
  'styles:',
  '  heading:',
  '    fontSize: 24 # title size',
  '    textAlign: center',
  'sections:',
  '  body:',
  '    items:',
  '      - type: text',
  '        text: 領収書',
  '        styleNames: [ heading ]',
  '      - type: text',
  '        data: { key: customerName }',
  '      - type: rect',
  '        box: { x: 0, y: 100, w: 200, h: 40 }',
  '',
].join('\n');

function apply(source: string, op: Op): string {
  const doc = parseTemplate(source);
  const result = applyOp(doc, op);
  expect(result.ok).toBe(true);
  return String(doc);
}

const ITEM0 = 'sections.body.items[0]';
const ITEM1 = 'sections.body.items[1]';
const ITEM2 = 'sections.body.items[2]';

describe('setScalar', () => {
  it('changes only the targeted value, preserving comments and key order', () => {
    const out = apply(FIXTURE, {
      op: 'setScalar',
      path: 'defaults',
      keys: ['currency'],
      value: 'USD',
    });
    expect(out).toBe(FIXTURE.replace('currency: JPY', 'currency: USD'));
  });

  it('sets a nested scalar and keeps the sibling comment', () => {
    const out = apply(FIXTURE, {
      op: 'setScalar',
      path: 'styles.heading',
      keys: ['fontSize'],
      value: 18,
    });
    expect(out).toContain('fontSize: 18 # title size');
    expect(out).toContain('textAlign: center');
  });

  it('adds a new key without disturbing existing ones', () => {
    const out = apply(FIXTURE, { op: 'setScalar', path: 'defaults', keys: ['style'], value: 'x' });
    expect(out).toContain('currency: JPY');
    expect(out).toContain('style: x');
  });

  it('sets a value in an existing intermediate map', () => {
    const out = apply(FIXTURE, { op: 'setScalar', path: ITEM2, keys: ['box', 'x'], value: 12 });
    const box = parseTemplate(out).toJS().sections.body.items[2].box;
    expect(box).toEqual({ x: 12, y: 100, w: 200, h: 40 });
  });

  it('creates one missing intermediate map', () => {
    const out = apply(FIXTURE, { op: 'setScalar', path: ITEM1, keys: ['box', 'x'], value: 5 });
    expect(parseTemplate(out).toJS().sections.body.items[1].box).toEqual({ x: 5 });
  });

  it('creates two missing intermediate maps', () => {
    const out = apply(FIXTURE, {
      op: 'setScalar',
      path: ITEM1,
      keys: ['a', 'b', 'c'],
      value: 1,
    });
    expect(parseTemplate(out).toJS().sections.body.items[1].a).toEqual({ b: { c: 1 } });
  });

  it('fails when the path does not resolve, leaving the doc untouched', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, { op: 'setScalar', path: 'nope', keys: ['a'], value: 1 });
    expect(result).toEqual({
      ok: false,
      error: { code: 'path_not_found', message: 'no node at nope' },
    });
    expect(String(doc)).toBe(FIXTURE);
  });

  it('fails when the path is not a map', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, {
      op: 'setScalar',
      path: 'sections.body.items',
      keys: ['a'],
      value: 1,
    });
    expect(result.ok === false && result.error.code).toBe('not_a_map');
  });

  it('fails when an intermediate key is a scalar, not a map', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, { op: 'setScalar', path: ITEM0, keys: ['text', 'sub'], value: 1 });
    expect(result.ok === false && result.error.code).toBe('not_a_map');
    expect(String(doc)).toBe(FIXTURE);
  });

  it.each([Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NaN])(
    'refuses the non-finite number %s the engine would parse-reject',
    (value) => {
      const doc = parseTemplate(FIXTURE);
      const result = applyOp(doc, { op: 'setScalar', path: 'defaults', keys: ['x'], value });
      expect(result.ok === false && result.error.code).toBe('invalid_value');
      expect(String(doc)).toBe(FIXTURE);
    },
  );

  it('clips an over-long path echoed in an error message', () => {
    const doc = parseTemplate(FIXTURE);
    const longPath = 'a'.repeat(300);
    const result = applyOp(doc, { op: 'setScalar', path: longPath, keys: ['a'], value: 1 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('path_not_found');
      expect(result.error.message.length).toBeLessThan(250);
      expect(result.error.message).toContain('…');
    }
  });
});

describe('setScalar key-path caps', () => {
  it('rejects an empty key path', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, { op: 'setScalar', path: 'defaults', keys: [], value: 1 });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
    expect(String(doc)).toBe(FIXTURE);
  });

  it('rejects a key path deeper than the cap', () => {
    const doc = parseTemplate(FIXTURE);
    const keys = Array.from({ length: MAX_KEY_DEPTH + 1 }, (_, i) => `k${i}`);
    const result = applyOp(doc, { op: 'setScalar', path: 'defaults', keys, value: 1 });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
  });

  it('rejects an empty-string key segment', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, { op: 'setScalar', path: ITEM2, keys: ['box', ''], value: 1 });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
  });
});

describe('setStrings', () => {
  it('writes a flow sequence of strings, matching the preset list form', () => {
    const out = apply(FIXTURE, {
      op: 'setStrings',
      path: ITEM1,
      keys: ['styleNames'],
      values: ['bold', 'muted'],
    });
    expect(out).toContain('styleNames: [ bold, muted ]');
  });

  it('replaces an existing string list', () => {
    const out = apply(FIXTURE, {
      op: 'setStrings',
      path: ITEM0,
      keys: ['styleNames'],
      values: ['title'],
    });
    expect(out).toContain('styleNames: [ title ]');
    expect(out).not.toContain('[ heading ]');
  });

  it('rejects an empty string list (removeKey clears instead)', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, {
      op: 'setStrings',
      path: ITEM0,
      keys: ['styleNames'],
      values: [],
    });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
    expect(String(doc)).toBe(FIXTURE);
  });

  it('rejects a list over the cap', () => {
    const doc = parseTemplate(FIXTURE);
    const values = Array.from({ length: MAX_STRING_VALUES + 1 }, (_, i) => `s${i}`);
    const result = applyOp(doc, { op: 'setStrings', path: ITEM0, keys: ['styleNames'], values });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
  });

  it('rejects an out-of-shape key path before touching the document', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, { op: 'setStrings', path: ITEM0, keys: [], values: ['a'] });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
    expect(String(doc)).toBe(FIXTURE);
  });
});

describe('removeKey', () => {
  it('removes a top-level key and leaves the rest byte-identical', () => {
    const out = apply(FIXTURE, { op: 'removeKey', path: 'defaults', keys: ['locale'] });
    expect(out).toBe(FIXTURE.replace('  locale: ja-JP\n', ''));
  });

  it('removes a nested key but keeps the still-populated parent', () => {
    const out = apply(FIXTURE, { op: 'removeKey', path: ITEM2, keys: ['box', 'x'] });
    expect(parseTemplate(out).toJS().sections.body.items[2].box).toEqual({ y: 100, w: 200, h: 40 });
  });

  it('prunes an intermediate map left empty by the removal', () => {
    const out = apply(FIXTURE, { op: 'removeKey', path: ITEM1, keys: ['data', 'key'] });
    expect(parseTemplate(out).toJS().sections.body.items[1]).toEqual({ type: 'text' });
    expect(out).not.toContain('data:');
  });

  it('fails when the final key is absent', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, { op: 'removeKey', path: 'defaults', keys: ['missing'] });
    expect(result.ok === false && result.error.code).toBe('key_not_found');
    expect(String(doc)).toBe(FIXTURE);
  });

  it('fails when an intermediate key is absent', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, { op: 'removeKey', path: ITEM1, keys: ['nope', 'key'] });
    expect(result.ok === false && result.error.code).toBe('key_not_found');
    expect(String(doc)).toBe(FIXTURE);
  });

  it('fails when an intermediate key is a scalar, not a map', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, { op: 'removeKey', path: ITEM0, keys: ['text', 'x'] });
    expect(result.ok === false && result.error.code).toBe('not_a_map');
  });

  it('fails when the path is not a map', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, { op: 'removeKey', path: 'sections.body.items', keys: ['a'] });
    expect(result.ok === false && result.error.code).toBe('not_a_map');
  });

  it('rejects an empty key path', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, { op: 'removeKey', path: 'defaults', keys: [] });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
  });
});

describe('removeKey and an entry its author named', () => {
  const lines = (...text: string[]) => [...text, ''].join('\n');
  const TWO = lines(
    'styles:',
    '  # the first',
    '  s: { fontSize: 9 }',
    '  # the second',
    '  t:',
    '    color: red',
  );

  it('leaves a named style in its place, with its comment', () => {
    expect(apply(TWO, { op: 'removeKey', keys: ['styles', 's', 'fontSize'] })).toBe(
      TWO.replace('{ fontSize: 9 }', '{}'),
    );
    expect(apply(TWO, { op: 'removeKey', keys: ['styles', 't', 'color'] })).toBe(
      TWO.replace('t:\n    color: red', 't: {}'),
    );
  });

  it('leaves the only one', () => {
    const only = lines('styles:', '  s:', '    fontSize: 9');
    expect(apply(only, { op: 'removeKey', keys: ['styles', 's', 'fontSize'] })).toBe(
      lines('styles:', '  s: {}'),
    );
  });

  it('removes the entry an op names, and the map of the last one with it', () => {
    const one = apply(TWO, { op: 'removeKey', keys: ['styles', 's'] });
    expect(one).toBe(lines('styles:', '  # the first', '  # the second', '  t:', '    color: red'));
    expect(
      apply(lines('styles: { s: {} }', 'name: n'), { op: 'removeKey', keys: ['styles', 's'] }),
    ).toBe(lines('name: n'));
  });

  // The maps whose keys are names, in both documents, and a name that is also a key.
  it.each<[string, string, string | undefined, readonly string[], string]>([
    [
      'a style, by a path',
      'styles: { s: { color: red } }',
      'styles',
      ['s', 'color'],
      'styles: { s: {} }',
    ],
    [
      'a style with the name of a key',
      'styles: { styles: { color: red } }',
      undefined,
      ['styles', 'styles', 'color'],
      'styles: { styles: {} }',
    ],
    [
      'a map below a style',
      'styles: { s: { borderWidth: { top: 1 } } }',
      undefined,
      ['styles', 's', 'borderWidth', 'top'],
      'styles: { s: {} }',
    ],
    [
      'a format',
      'formats: { f: { pattern: y } }',
      undefined,
      ['formats', 'f', 'pattern'],
      'formats: { f: {} }',
    ],
    [
      'a data item',
      'properties: { a: { title: A } }',
      undefined,
      ['properties', 'a', 'title'],
      'properties: { a: {} }',
    ],
    [
      'a data item in a group',
      'properties: { a: { properties: { b: { title: B } } } }',
      undefined,
      ['properties', 'a', 'properties', 'b', 'title'],
      'properties: { a: { properties: { b: {} } } }',
    ],
    [
      'a data item in a list',
      'properties: { a: { items: { properties: { b: { title: B } } } } }',
      undefined,
      ['properties', 'a', 'items', 'properties', 'b', 'title'],
      'properties: { a: { items: { properties: { b: {} } } } }',
    ],
    [
      'a declaration',
      'items: [ { type: text, bindings: { n: { format: x } } } ]',
      'items[0]',
      ['bindings', 'n', 'format'],
      'items: [ { type: text, bindings: { n: {} } } ]',
    ],
    [
      'a declaration of an item in a container',
      'items: [ { type: container, items: [ { type: text, bindings: { n: { format: x } } } ] } ]',
      'items[0].items[0]',
      ['bindings', 'n', 'format'],
      'items: [ { type: container, items: [ { type: text, bindings: { n: {} } } ] } ]',
    ],
    [
      'a declaration, by a path',
      'items: [ { type: text, bindings: { n: { format: x } } } ]',
      'items[0].bindings',
      ['n', 'format'],
      'items: [ { type: text, bindings: { n: {} } } ]',
    ],
  ])('leaves %s', (_name, source, path, keys, expected) => {
    expect(apply(`${source}\n`, { op: 'removeKey', path, keys })).toBe(`${expected}\n`);
  });

  it.each<[string, string, string | undefined, readonly string[], string]>([
    [
      'the default text style',
      'name: n\ndefaults: { style: { color: red } }',
      undefined,
      ['defaults', 'style', 'color'],
      'name: n',
    ],
    [
      'the map `items` of a data item',
      'properties: { a: { type: array, items: { title: A } } }',
      undefined,
      ['properties', 'a', 'items', 'title'],
      'properties: { a: { type: array } }',
    ],
    [
      'an emptied map in a list that is no item',
      'z: [ { a: 1, bindings: { n: { x: 1 } } } ]',
      'z[0]',
      ['bindings', 'n', 'x'],
      'z: [ { a: 1 } ]',
    ],
    [
      'a map the catalog does not know',
      'name: n\nplugins: { p: { x: 1 } }',
      undefined,
      ['plugins', 'p', 'x'],
      'name: n',
    ],
    [
      'one in a list of lists',
      'z: [ [ 1 ], { a: { b: 1 }, c: 1 } ]',
      'z[1]',
      ['a', 'b'],
      'z: [ [ 1 ], { c: 1 } ]',
    ],
  ])('takes %s, as before', (_name, source, path, keys, expected) => {
    expect(apply(`${source}\n`, { op: 'removeKey', path, keys })).toBe(`${expected}\n`);
  });
});

describe('removeKey and a map its item needs', () => {
  const lines = (...text: string[]) => [...text, ''].join('\n');
  /** What is left after `keys` go from the map the whole document is. */
  const without = (source: string, ...keys: string[]) => {
    const out = apply(source, { op: 'removeKey', keys });
    expect(String(parseTemplate(out))).toBe(out);
    return out;
  };

  it.each<[string, string, string]>([
    ['flow', '{ type: rect, box: { gap: 4 } }\n', '{ type: rect, box: {} }\n'],
    ['block', lines('type: rect', 'box:', '  gap: 4'), lines('type: rect', 'box: {}')],
    [
      'anchored, and used elsewhere',
      lines('type: rect', 'box: &b', '  gap: 4', 'z: *b'),
      lines('type: rect', 'box: &b {}', 'z: *b'),
    ],
    [
      'anchored, and used nowhere',
      lines('type: rect', 'box: &b { gap: 4 }'),
      lines('type: rect', 'box: &b {}'),
    ],
    [
      'with comments',
      lines('type: rect', '# the frame', 'box: { gap: 4 } # beside', 'z: 1'),
      lines('type: rect', '# the frame', 'box: {} # beside', 'z: 1'),
    ],
    [
      'the type after the box',
      lines('box: { gap: 4 }', 'type: rect'),
      lines('box: {}', 'type: rect'),
    ],
    [
      'the type an alias of a text',
      lines('z: &t rect', 'type: *t', 'box: { gap: 4 }'),
      lines('z: &t rect', 'type: *t', 'box: {}'),
    ],
  ])('leaves the box of a rectangle empty: %s', (_name, source, expected) => {
    expect(without(source, 'box', 'gap')).toBe(expected);
  });

  it('takes the maps below it that the removal emptied', () => {
    const source = '{ type: rect, box: { padding: { top: 1 } } }\n';
    expect(without(source, 'box', 'padding', 'top')).toBe('{ type: rect, box: {} }\n');
  });

  it('takes the maps it is in no more than before', () => {
    const source = '{ a: { type: rect, box: { gap: 4 } } }\n';
    expect(without(source, 'a', 'box', 'gap')).toBe('{ a: { type: rect, box: {} } }\n');
  });

  it('removes the map itself when the op names it', () => {
    expect(without('{ type: rect, box: { gap: 4 } }\n', 'box')).toBe('{ type: rect }\n');
  });

  it.each<[string, string, string]>([
    ['aliased', 'an alias', lines('z: &b { gap: 4 }', 'type: rect', 'box: *b')],
    ['not_a_map', '`~`', lines('type: rect', 'box: ~')],
    ['key_not_found', 'already empty', lines('type: rect', 'box: {}')],
  ])('refuses with %s a box that is %s, changing nothing', (code, _name, source) => {
    const doc = parseTemplate(source);
    const result = applyOp(doc, { op: 'removeKey', keys: ['box', 'gap'] });
    expect(result.ok === false && result.error.code).toBe(code);
    expect(String(doc)).toBe(source);
  });

  it('leaves the box of no other type of item', () => {
    const kept = itemTypes().filter((type) =>
      without(`{ type: ${type}, box: { gap: 4 } }\n`, 'box', 'gap').includes('box:'),
    );
    expect(kept).toEqual(['rect']);
  });

  it.each<[string, readonly string[]]>([
    ['line', ['from', 'to']],
    ['table', ['data']],
    ['repeat', ['data', 'cell']],
    ['repeat_flow', ['data', 'item']],
    ['list', ['data']],
    ['char_grid', ['grid']],
    ['text', []],
    ['image', []],
    ['qr_code', []],
  ])('leaves the other maps an item of type %s needs: %j', (type, expected) => {
    const maps = ['from', 'to', 'data', 'cell', 'item', 'grid', 'style', 'link'];
    const kept = maps.filter((key) =>
      without(`{ type: ${type}, ${key}: { a: 1 } }\n`, key, 'a').includes(`${key}:`),
    );
    expect(kept).toEqual(expected);
  });

  it.each<[string, string]>([
    ['no type, as a frame has', '{ z: 1, box: { gap: 4 } }\n'],
    ['a type the engine does not know', '{ type: nope, box: { gap: 4 } }\n'],
    ['the name of an object prototype', '{ type: constructor, box: { gap: 4 } }\n'],
    ['a number', '{ type: 5, box: { gap: 4 } }\n'],
    ['nothing', '{ type: ~, box: { gap: 4 } }\n'],
    ['a map', '{ type: { rect: 1 }, box: { gap: 4 } }\n'],
    ['a list', '{ type: [ rect ], box: { gap: 4 } }\n'],
    ['an alias of a map', '{ z: &t { rect: 1 }, type: *t, box: { gap: 4 } }\n'],
  ])('takes the emptied box where the type is %s', (_name, source) => {
    expect(without(source, 'box', 'gap')).toBe(source.replace(', box: { gap: 4 }', ''));
  });

  it('reads a type an op wrote', () => {
    const doc = parseTemplate('{ box: { gap: 4 } }\n');
    expect(applyOp(doc, { op: 'setScalar', keys: ['type'], value: 'rect' }).ok).toBe(true);
    expect(applyOp(doc, { op: 'removeKey', keys: ['box', 'gap'] }).ok).toBe(true);
    expect(parseTemplate(String(doc)).toJS()).toEqual({ box: {}, type: 'rect' });
  });

  it.each(['string', 'number', 'integer', 'boolean', 'array', 'object'])(
    'takes an emptied map of a definition of type %s, as before',
    (type) => {
      const doc = `{ properties: { box: { type: ${type}, title: t, data: { a: 1 }, box: { a: 1 } } } }\n`;
      const at = ['properties', 'box'];
      const out = without(doc, ...at, 'data', 'a');
      expect(without(out, ...at, 'box', 'a')).toBe(
        `{ properties: { box: { type: ${type}, title: t } } }\n`,
      );
    },
  );
});

describe('renameKey', () => {
  it('renames a nested map key in place, preserving the value node byte-for-byte', () => {
    // The `heading` style's value (its map + the `# title size` comment) must
    // survive intact — only the key scalar changes, and its map position holds.
    const out = apply(FIXTURE, { op: 'renameKey', path: 'styles', keys: ['heading'], to: 'title' });
    expect(out).toBe(FIXTURE.replace('  heading:', '  title:'));
    expect(out).toContain('fontSize: 24 # title size');
  });

  it('renames a root-level key (omitted path) without touching other keys', () => {
    const out = apply(FIXTURE, { op: 'renameKey', keys: ['name'], to: 'title' });
    expect(out).toBe(FIXTURE.replace('name: receipt', 'title: receipt'));
  });

  it('renames an op-created (raw-string) key, matching eemeli map.set keys too', () => {
    // A key added via a prior op is stored as a RAW STRING (map.set), not a
    // Scalar — findPairByKey must match that form as well as parsed Scalar keys.
    const doc = parseTemplate(FIXTURE);
    expect(applyOp(doc, { op: 'putValue', keys: ['styles', 'sub'], value: {} }).ok).toBe(true);
    const result = applyOp(doc, { op: 'renameKey', keys: ['styles', 'sub'], to: 'renamed' });
    expect(result.ok).toBe(true);
    const styles = parseTemplate(String(doc)).toJS().styles;
    expect(styles).toHaveProperty('renamed');
    expect(styles).not.toHaveProperty('sub');
  });

  it('fails when the final key is absent', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, { op: 'renameKey', path: 'defaults', keys: ['missing'], to: 'x' });
    expect(result.ok === false && result.error.code).toBe('key_not_found');
    expect(String(doc)).toBe(FIXTURE);
  });

  it('fails when an intermediate key is absent', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, {
      op: 'renameKey',
      path: 'defaults',
      keys: ['nope', 'x'],
      to: 'y',
    });
    expect(result.ok === false && result.error.code).toBe('key_not_found');
    expect(String(doc)).toBe(FIXTURE);
  });

  it('fails when an intermediate key is a scalar, not a map', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, {
      op: 'renameKey',
      path: 'defaults',
      keys: ['locale', 'x'],
      to: 'y',
    });
    expect(result.ok === false && result.error.code).toBe('not_a_map');
  });

  it('fails when the path does not resolve to a map', () => {
    const doc = parseTemplate(FIXTURE);
    const missing = applyOp(doc, {
      op: 'renameKey',
      path: 'sections.footer',
      keys: ['a'],
      to: 'b',
    });
    expect(missing.ok === false && missing.error.code).toBe('path_not_found');
    const notMap = applyOp(doc, {
      op: 'renameKey',
      path: 'sections.body.items',
      keys: ['a'],
      to: 'b',
    });
    expect(notMap.ok === false && notMap.error.code).toBe('not_a_map');
  });

  it('rejects an empty rename target', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, { op: 'renameKey', path: 'defaults', keys: ['locale'], to: '' });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
    expect(String(doc)).toBe(FIXTURE);
  });

  it('rejects renaming a key to itself', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, {
      op: 'renameKey',
      path: 'defaults',
      keys: ['locale'],
      to: 'locale',
    });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
    expect(String(doc)).toBe(FIXTURE);
  });

  it('rejects a target that collides with an existing key', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, {
      op: 'renameKey',
      path: 'defaults',
      keys: ['locale'],
      to: 'currency',
    });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
    expect(String(doc)).toBe(FIXTURE);
  });

  it('rejects an empty key path', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, { op: 'renameKey', path: 'defaults', keys: [], to: 'x' });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
  });

  it('rejects a key path deeper than the cap', () => {
    const doc = parseTemplate(FIXTURE);
    const keys = Array.from({ length: MAX_KEY_DEPTH + 1 }, (_, i) => `k${i}`);
    const result = applyOp(doc, { op: 'renameKey', path: 'defaults', keys, to: 'x' });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
  });

  it('authors a YAML-syntax rename target as a quoted scalar (no structural injection)', () => {
    // A hostile `to` carrying `: ` / quotes / a newline must land as ONE quoted
    // map key that round-trips to the exact string, never a second key or block.
    for (const to of ['a: b', 'has "quotes"', 'line1\nline2', '[flow]', '#comment']) {
      const doc = parseTemplate(FIXTURE);
      const result = applyOp(doc, { op: 'renameKey', path: 'styles', keys: ['heading'], to });
      expect(result.ok).toBe(true);
      const styles = parseTemplate(String(doc)).toJS().styles;
      expect(Object.keys(styles)).toContain(to);
    }
  });

  it('holds the serialized fixed point after a rename', () => {
    const out = apply(FIXTURE, { op: 'renameKey', path: 'styles', keys: ['heading'], to: 'title' });
    expect(String(parseTemplate(out))).toBe(out);
  });

  it('keeps a comment line and blank line above the renamed key', () => {
    // At the root level the `# comment` above an entry (and its preceding blank
    // line) attach to the KEY node itself — a wholesale key replacement that
    // does not carry them over silently deletes the author's comment.
    const source = ['name: x', '', '# document styles', 'styles:', '  h: { fontSize: 1 }', ''].join(
      '\n',
    );
    const out = apply(source, { op: 'renameKey', keys: ['styles'], to: 'renamed' });
    expect(out).toBe(source.replace('styles:', 'renamed:'));
  });

  it('keeps an anchored key working: the alias still serializes after the rename', () => {
    // Dropping the key's anchor would make the NEXT serialization throw
    // "Unresolved alias" — a crash reachable from a hostile-but-valid document.
    const source = ['&s heading: { fontSize: 1 }', 'ref: *s', ''].join('\n');
    const out = apply(source, { op: 'renameKey', keys: ['heading'], to: 'title' });
    expect(out).toContain('&s title:');
    expect(out).toContain('ref: *s');
  });
});

describe('putValue', () => {
  it('creates an empty map at a new key (the create-style form)', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, { op: 'putValue', keys: ['styles', 'framed'], value: {} });
    expect(result.ok).toBe(true);
    expect(parseTemplate(String(doc)).toJS().styles.framed).toEqual({});
    expect(String(doc)).toContain('framed: {}');
  });

  it('sets a nested map, a scalar, and an array value', () => {
    const nested = apply(FIXTURE, {
      op: 'putValue',
      keys: ['styles', 'box'],
      value: { borderWidth: 1, borderColor: '#333333' },
    });
    expect(parseTemplate(nested).toJS().styles.box).toEqual({
      borderWidth: 1,
      borderColor: '#333333',
    });
    const scalar = apply(FIXTURE, {
      op: 'putValue',
      path: 'defaults',
      keys: ['currency'],
      value: 'USD',
    });
    expect(parseTemplate(scalar).toJS().defaults.currency).toBe('USD');
    const array = apply(FIXTURE, {
      op: 'putValue',
      path: ITEM0,
      keys: ['styleNames'],
      value: ['heading', 'framed'],
    });
    expect(parseTemplate(array).toJS().sections.body.items[0].styleNames).toEqual([
      'heading',
      'framed',
    ]);
  });

  it('replaces an existing value and auto-creates intermediate maps', () => {
    const replaced = apply(FIXTURE, {
      op: 'putValue',
      path: 'defaults',
      keys: ['locale'],
      value: 'en-US',
    });
    expect(parseTemplate(replaced).toJS().defaults.locale).toBe('en-US');
    const created = apply(FIXTURE, {
      op: 'putValue',
      keys: ['page', 'margin', 'top'],
      value: 10,
    });
    expect(parseTemplate(created).toJS().page.margin.top).toBe(10);
  });

  it('rejects a non-finite number in the value without mutating', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, {
      op: 'putValue',
      keys: ['styles', 'x'],
      value: { infinite: Number.POSITIVE_INFINITY },
    });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
    expect(String(doc)).toBe(FIXTURE);
  });

  it('rejects a value deeper than the snippet cap without mutating', () => {
    let value: SnippetValue = 'leaf';
    for (let i = 0; i <= MAX_SNIPPET_DEPTH; i++) {
      value = { nested: value };
    }
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, { op: 'putValue', keys: ['styles', 'x'], value });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
    expect(String(doc)).toBe(FIXTURE);
  });

  it('rejects a value over the snippet node budget without mutating', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, {
      op: 'putValue',
      keys: ['styles', 'x'],
      value: Array.from({ length: MAX_SNIPPET_NODES + 1 }, () => 'x'),
    });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
    expect(String(doc)).toBe(FIXTURE);
  });

  it('rejects a CYCLIC value without hanging (depth bound terminates it)', () => {
    const cycle: Record<string, unknown> = {};
    cycle.self = cycle;
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, {
      op: 'putValue',
      keys: ['styles', 'x'],
      value: cycle as SnippetValue,
    });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
    expect(String(doc)).toBe(FIXTURE);
  });

  it('rejects a non-plain-object map (class instance) in the value', () => {
    class Sneaky {
      fontSize = 1;
    }
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, {
      op: 'putValue',
      keys: ['styles', 'x'],
      value: new Sneaky() as unknown as SnippetValue,
    });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
    expect(String(doc)).toBe(FIXTURE);
  });

  it('rejects an empty key path', () => {
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, { op: 'putValue', keys: [], value: {} });
    expect(result.ok === false && result.error.code).toBe('invalid_value');
  });

  it('treats a __proto__ key in the value as inert data, never polluting prototypes', () => {
    const hostile = JSON.parse('{"__proto__": {"polluted": true}, "real": 1}');
    const doc = parseTemplate(FIXTURE);
    const result = applyOp(doc, { op: 'putValue', keys: ['styles', 'evil'], value: hostile });
    expect(result.ok).toBe(true);
    expect(Object.prototype).not.toHaveProperty('polluted');
    expect({} as { polluted?: boolean }).not.toHaveProperty('polluted');
    // The hostile key serializes as PLAIN DATA — a reparse shows it as an
    // ordinary quoted map key, not a dropped or prototype-bound entry.
    const out = String(doc);
    expect(out).toContain('__proto__');
    expect(out).toContain('real: 1');
    expect(String(parseTemplate(out))).toBe(out);
  });

  it('holds the serialized fixed point after a putValue', () => {
    const out = apply(FIXTURE, {
      op: 'putValue',
      keys: ['styles', 'framed'],
      value: { borderWidth: 1 },
    });
    expect(String(parseTemplate(out))).toBe(out);
  });
});

describe('writing under a key whose value is null', () => {
  const HEIGHT = { path: 't', keys: ['header', 'height'] };
  const SET: Op = { op: 'setScalar', ...HEIGHT, value: 30 };
  /** A map `t` holding the given lines. */
  const under = (...lines: string[]) =>
    ['t:', ...lines.map((line) => (line === '' ? '' : `  ${line}`)), ''].join('\n');

  it.each<[string, string, string]>([
    [
      'a comment beside `~`',
      under('header: ~ # keep me', 'z: 1'),
      under('header:', '  # keep me', '  height: 30', 'z: 1'),
    ],
    [
      'a comment beside nothing',
      under('header: # keep me', 'z: 1'),
      under('header:', '  # keep me', '  height: 30', 'z: 1'),
    ],
    [
      'a comment beside `null`',
      under('header: null # c', 'z: 1'),
      under('header:', '  # c', '  height: 30', 'z: 1'),
    ],
    [
      'comments under the key',
      under('header:', '  # height: 20', '  # keep below', 'z: 1'),
      under('header:', '  # height: 20', '  # keep below', '  height: 30', 'z: 1'),
    ],
    [
      'comments on both sides of `~`',
      under('header:', '  # over', '  ~ # beside', 'z: 1'),
      under('header:', '  # over', '  # beside', '  height: 30', 'z: 1'),
    ],
    [
      'comments on the lines around',
      under('# above', 'header: ~', '# after', 'z: 1'),
      under('# above', 'header:', '  height: 30', '# after', 'z: 1'),
    ],
    [
      'a comment after an empty key, which the parser gives to that key',
      under('header:', '# about z', 'z: 1'),
      under('header:', '  # about z', '  height: 30', '', 'z: 1'),
    ],
    [
      'a blank line before the key',
      under('a: 1', '', 'header: ~'),
      under('a: 1', '', 'header:', '  height: 30'),
    ],
    ['no comment', under('header: ~', 'z: 1'), under('header:', '  height: 30', 'z: 1')],
    ['a flow map', 't: { header: ~, z: 1 }\n', 't: { header: { height: 30 }, z: 1 }\n'],
    ['a key alone in a flow map', 't: { header, z: 1 }\n', 't: { header: { height: 30 }, z: 1 }\n'],
    [
      'an anchor no alias uses, which goes',
      under('header: &h ~ # c', 'z: 1'),
      under('header:', '  # c', '  height: 30', 'z: 1'),
    ],
    [
      'a tag, which goes',
      under('header: !!null ~ # c', 'z: 1'),
      under('header:', '  # c', '  height: 30', 'z: 1'),
    ],
  ])('creates the map there: %s', (_name, source, expected) => {
    const out = apply(source, SET);
    expect(out).toBe(expected);
    expect(String(parseTemplate(out))).toBe(out);
  });

  it('keeps a blank line under the key', () => {
    const out = apply('t:\n  header:\n\n    # c\n    ~\n  z: 1\n', SET);
    expect(out).toBe('t:\n  header:\n\n    # c\n    height: 30\n  z: 1\n');
    expect(String(parseTemplate(out))).toBe(out);
  });

  it('creates every map below the null', () => {
    const out = apply(under('a: ~ # c'), {
      op: 'setScalar',
      path: 't',
      keys: ['a', 'b', 'c'],
      value: 30,
    });
    expect(out).toBe(under('a:', '  # c', '  b:', '    c: 30'));
    expect(String(parseTemplate(out))).toBe(out);
  });

  it('creates the map at the document root', () => {
    const out = apply('page: ~ # c\nz: 1\n', {
      op: 'setScalar',
      keys: ['page', 'margin', 'top'],
      value: 1,
    });
    expect(out).toBe('page:\n  # c\n  margin:\n    top: 1\nz: 1\n');
    expect(String(parseTemplate(out))).toBe(out);
  });

  it.each<[string, Op, string]>([
    ['putValue', { op: 'putValue', ...HEIGHT, value: { min: 1 } }, 'height:\n      min: 1'],
    ['setStrings', { op: 'setStrings', ...HEIGHT, values: ['a', 'b'] }, 'height: [ a, b ]'],
  ])('creates the map for %s too', (_name, op, written) => {
    const out = apply(under('header: ~ # c'), op);
    expect(out).toBe(`t:\n  header:\n    # c\n    ${written}\n`);
    expect(String(parseTemplate(out))).toBe(out);
  });

  it.each<[string, string, string]>([
    ['aliased', 'an alias elsewhere uses the anchor', under('header: &h ~ # c', 'z: *h')],
    ['aliased', 'the key holds an alias of a null', under('a: &h ~', 'header: *h')],
    ['not_a_map', 'a number', under('header: 5')],
    ['not_a_map', '0', under('header: 0')],
    ['not_a_map', 'false', under('header: false')],
    ['not_a_map', 'an empty string', under('header: ""')],
    ['not_a_map', 'an empty list', under('header: []')],
    ['not_a_map', 'the null is what `path` names', 't: ~ # c\n'],
  ])('refuses with %s, changing nothing: %s', (code, _name, source) => {
    const doc = parseTemplate(source);
    const result = applyOp(doc, SET);
    expect(result.ok === false && result.error.code).toBe(code);
    expect(String(doc)).toBe(source);
  });

  it.each<Op>([
    { op: 'removeKey', ...HEIGHT },
    { op: 'renameKey', ...HEIGHT, to: 'size' },
  ])('still refuses $op, which creates nothing', (op) => {
    const source = under('header: ~ # c');
    const doc = parseTemplate(source);
    const result = applyOp(doc, op);
    expect(result.ok === false && result.error.code).toBe('not_a_map');
    expect(String(doc)).toBe(source);
  });

  it('prunes the key when what was written is removed', () => {
    const written = apply(under('header: ~', 'z: 1'), SET);
    expect(apply(written, { op: 'removeKey', ...HEIGHT })).toBe(under('z: 1'));
  });
});

describe('putValue over a null at its last key', () => {
  const at = (key: string, value: SnippetValue): Op => ({
    op: 'putValue',
    path: 't',
    keys: [key],
    value,
  });
  const HEADER = at('header', { height: 30, repeat: true });
  /** A map `t` holding the given lines. */
  const under = (...lines: string[]) =>
    ['t:', ...lines.map((line) => (line === '' ? '' : `  ${line}`)), ''].join('\n');

  it.each<[string, string, string]>([
    [
      'a comment beside `~`',
      under('header: ~ # keep me', 'z: 1'),
      under('header:', '  # keep me', '  height: 30', '  repeat: true', 'z: 1'),
    ],
    [
      'a comment beside nothing',
      under('header: # keep me', 'z: 1'),
      under('header:', '  # keep me', '  height: 30', '  repeat: true', 'z: 1'),
    ],
    [
      'comments under the key',
      under('header:', '  # height: 20', '  # keep below', 'z: 1'),
      under(
        'header:',
        '  # height: 20',
        '  # keep below',
        '  height: 30',
        '  repeat: true',
        'z: 1',
      ),
    ],
    [
      'comments on both sides of `~`',
      under('header:', '  # over', '  ~ # beside', 'z: 1'),
      under('header:', '  # over', '  # beside', '  height: 30', '  repeat: true', 'z: 1'),
    ],
    [
      'a blank line before the key',
      under('a: 1', '', 'header: ~ # c'),
      under('a: 1', '', 'header:', '  # c', '  height: 30', '  repeat: true'),
    ],
    [
      'a flow map',
      't: { header: ~, z: 1 }\n',
      't: { header: { height: 30, repeat: true }, z: 1 }\n',
    ],
    [
      'an anchor no alias uses, which goes',
      under('header: &h ~ # c', 'z: 1'),
      under('header:', '  # c', '  height: 30', '  repeat: true', 'z: 1'),
    ],
    [
      'a tag, which goes',
      under('header: !!null ~ # c', 'z: 1'),
      under('header:', '  # c', '  height: 30', '  repeat: true', 'z: 1'),
    ],
  ])('keeps the comments before the first entry of a map: %s', (_name, source, expected) => {
    const out = apply(source, HEADER);
    expect(out).toBe(expected);
    expect(String(parseTemplate(out))).toBe(out);
    const byKey = apply(
      apply(source, { op: 'putValue', path: 't', keys: ['header', 'height'], value: 30 }),
      { op: 'putValue', path: 't', keys: ['header', 'repeat'], value: true },
    );
    expect(out).toBe(byKey);
  });

  it.each<[string, SnippetValue, string[]]>([
    ['maps', [{ when: { key: '' } }], ['- when:', '    key: ""']],
    ['scalars', ['a', 'b'], ['- a', '- b']],
  ])('keeps the comment before the first entry of a list of %s', (_name, value, entries) => {
    const out = apply(under('conditionalStyles: ~ # c', 'z: 1'), at('conditionalStyles', value));
    expect(out).toBe(
      under('conditionalStyles:', '  # c', ...entries.map((line) => `  ${line}`), 'z: 1'),
    );
    expect(String(parseTemplate(out))).toBe(out);
  });

  it.each<[string, Op, string]>([
    ['an empty map', at('header', {}), 'header: {}'],
    ['an empty list', at('header', []), 'header: []'],
    [
      'a flow list',
      { op: 'setStrings', path: 't', keys: ['header'], values: ['a', 'b'] },
      'header: [ a, b ]',
    ],
    ['a scalar', at('header', 'x'), 'header: x'],
  ])('replaces the comment too with %s, which has no line to put it before', (_name, op, line) => {
    const out = apply(under('header: ~ # c', 'z: 1'), op);
    expect(out).toBe(under(line, 'z: 1'));
    expect(String(parseTemplate(out))).toBe(out);
  });

  it.each<[string, string[]]>([
    ['an alias of a null', ['header: *n # c']],
    ['a number', ['header: 5 # c']],
    ['an empty string', ['header: "" # c']],
    ['a map', ['header:', '  # c', '  height: 1']],
  ])('replaces any other value whole: %s', (_name, header) => {
    const out = apply(under('n: &n ~', ...header, 'z: 1'), HEADER);
    expect(out).toBe(under('n: &n ~', 'header:', '  height: 30', '  repeat: true', 'z: 1'));
    expect(String(parseTemplate(out))).toBe(out);
  });

  it('refuses a null whose anchor an alias elsewhere uses, changing nothing', () => {
    const source = under('header: &h ~ # c', 'z: *h');
    const doc = parseTemplate(source);
    const result = applyOp(doc, HEADER);
    expect(result.ok === false && result.error.code).toBe('aliased');
    expect(String(doc)).toBe(source);
  });
});
