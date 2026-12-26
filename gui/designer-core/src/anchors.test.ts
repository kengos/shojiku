// Tests for what the ops do in a document with YAML anchors: an op that
// removes a value refuses when an alias outside it uses an anchor inside it, a
// move or a duplicate leaves every alias pointing where it did, and an op never
// edits through an alias. Driven through `Editor`, the entry point a host has.
// The last suite compares the outcome with what the `yaml` package resolves,
// over generated documents.

import { describe, expect, it } from 'vitest';
import { Alias, type Document, type Node, visit, type YAMLSeq } from 'yaml';
import { parseTemplate } from './document';
import { Editor } from './editor';
import { applyOp, type Op } from './ops';

const ITEMS = 'sections.body.items';
const FIRST = `${ITEMS}[0]`;
const SECOND = `${ITEMS}[1]`;

/** A template whose body holds the given item lines. */
const source = (...lines: string[]) =>
  ['sections:', '  body:', '    items:', ...lines.map((line) => `      ${line}`), ''].join('\n');

const refused = (message: string) => ({ ok: false, error: { code: 'aliased', message } });
const REFUSED = refused('a YAML alias elsewhere uses an anchor inside the value being removed');
const MOVE_REFUSED = refused('moving this item would change what a YAML alias points at');

/** The op is refused and leaves no trace: same bytes, no undo step. */
function refuses(text: string, op: Op, refusal = REFUSED) {
  const editor = Editor.create(text);
  expect(editor.apply(op)).toEqual(refusal);
  expect(editor.text()).toBe(text);
  expect(editor.canUndo()).toBe(false);
}

/** The op turns `text` into `after`, and undo and redo cross it. */
function turns(text: string, op: Op, after: string) {
  const editor = Editor.create(text);
  expect(editor.apply(op)).toEqual({ ok: true });
  expect(editor.text()).toBe(after);
  expect(editor.undo()).toBe(true);
  expect(editor.text()).toBe(text);
  expect(editor.redo()).toBe(true);
  expect(editor.text()).toBe(after);
}

const SHARED_DECLARATION = source(
  '- type: text',
  '  bindings:',
  '    f1: &d { key: a }',
  '- type: text',
  '  bindings:',
  '    f1: *d',
);

describe('removing a value that an alias elsewhere uses', () => {
  it('refuses the removal that would leave the alias without its anchor', () => {
    refuses(SHARED_DECLARATION, { op: 'removeKey', path: FIRST, keys: ['bindings', 'f1'] });
  });

  it('refuses the removal that would point the alias at an earlier anchor of the same name', () => {
    const text = `styles:\n  s: &d { key: other }\n${SHARED_DECLARATION}`;
    refuses(text, { op: 'removeKey', path: FIRST, keys: ['bindings', 'f1'] });
  });

  it('leaves the editor working after a refusal', () => {
    const editor = Editor.create(SHARED_DECLARATION);
    editor.apply({ op: 'setScalar', path: FIRST, keys: ['text'], value: 'x' });
    const edited = editor.text();
    expect(editor.apply({ op: 'removeItem', path: ITEMS, index: 0 })).toEqual(REFUSED);
    expect(editor.text()).toBe(edited);
    expect(editor.undo()).toBe(true);
    expect(editor.text()).toBe(SHARED_DECLARATION);
  });

  it('rolls a batch back when one of its removals is refused', () => {
    const editor = Editor.create(SHARED_DECLARATION);
    expect(
      editor.applyAll([
        { op: 'setScalar', path: FIRST, keys: ['text'], value: 'x' },
        { op: 'removeKey', path: FIRST, keys: ['bindings'] },
      ]),
    ).toEqual({ ...REFUSED, index: 1 });
    expect(editor.text()).toBe(SHARED_DECLARATION);
  });

  it('refuses for an anchor on the key that goes', () => {
    refuses(source('- &k text: a', '- text: *k'), { op: 'removeKey', path: FIRST, keys: ['text'] });
  });

  it('refuses for an anchor on the value that goes', () => {
    refuses(source('- data: &x { key: a }', '- data: *x'), {
      op: 'removeKey',
      path: FIRST,
      keys: ['data'],
    });
  });

  it('refuses for an anchor on the item itself and for one deep inside it', () => {
    const op: Op = { op: 'removeItem', path: ITEMS, index: 0 };
    refuses(source('- &i { type: text }', '- *i'), op);
    refuses(source('- items: [ { style: &s { fontSize: 1 } } ]', '- style: *s'), op);
  });

  it('refuses a removal at the document root', () => {
    refuses('anchors: { base: &b { fontSize: 1 } }\nstyles: { s: *b }\n', {
      op: 'removeKey',
      keys: ['anchors'],
    });
  });
});

describe('replacing a value that an alias elsewhere uses', () => {
  const at = { path: FIRST, keys: ['s'] } as const;
  const scalars: [string, Op][] = [
    ['setScalar', { op: 'setScalar', ...at, value: 'z' }],
    ['setScalar with a line break', { op: 'setScalar', ...at, value: 'y\nz' }],
  ];
  const nodes: [string, Op][] = [
    ['setStrings', { op: 'setStrings', ...at, values: ['z'] }],
    ['putValue of a map', { op: 'putValue', ...at, value: { a: 1 } }],
    ['putValue of a scalar', { op: 'putValue', ...at, value: 'z' }],
  ];

  it.each([...scalars, ...nodes])('refuses %s over a list', (_what, op) => {
    refuses(source('- s: &l [ a ]', '- s: *l'), op);
  });

  it.each([...scalars, ...nodes])('refuses %s over a map', (_what, op) => {
    refuses(source('- s: { a: &l b }', '- s: *l'), op);
  });

  it.each(nodes)('refuses %s over a scalar', (_what, op) => {
    refuses(source('- s: &l a', '- s: *l'), op);
  });

  it('keeps the anchor when a scalar is written over a scalar', () => {
    const text = source('- s: &l a', '- s: *l');
    const op = { op: 'setScalar', path: FIRST, keys: ['s'] } as const;
    turns(text, { ...op, value: 'z' }, source('- s: &l z', '- s: *l'));
    turns(text, { ...op, value: 'y\nz' }, source('- s: &l |-', '    y', '    z', '- s: *l'));
  });

  it('keeps the anchor when a key is renamed', () => {
    turns(
      source('- &k s: &l a', '- { t: *k, u: *l }'),
      { op: 'renameKey', path: FIRST, keys: ['s'], to: 'r' },
      source('- &k r: &l a', '- { t: *k, u: *l }'),
    );
  });

  it('writes a key that was not there, whatever the item holds under that name', () => {
    turns(
      source('- s: &l a', '- s: *l'),
      { op: 'putValue', path: FIRST, keys: ['box', 's'], value: 1 },
      source('- s: &l a', '  box:', '    s: 1', '- s: *l'),
    );
  });
});

describe('removing a value whose anchors nobody outside uses', () => {
  it('removes an anchor together with its aliases', () => {
    turns(
      source('- s: { a: &l x, b: *l }', '  t: 1'),
      { op: 'removeKey', path: FIRST, keys: ['s'] },
      source('- t: 1'),
    );
  });

  it('removes an anchor no alias uses', () => {
    turns(
      source('- s: &l a', '  t: 1', '- t: 2'),
      { op: 'removeKey', path: FIRST, keys: ['s'] },
      source('- t: 1', '- t: 2'),
    );
  });

  it('removes an anchor when the aliases of its name use another one', () => {
    turns(
      source('- s: &l a', '- s: &l b', '- s: *l'),
      { op: 'removeItem', path: ITEMS, index: 0 },
      source('- s: &l b', '- s: *l'),
    );
    turns(
      source('- s: &l a', '- s: *l', '- s: &l b'),
      { op: 'removeItem', path: ITEMS, index: 2 },
      source('- s: &l a', '- s: *l'),
    );
  });

  it('does not read the rest of the document when what goes has no anchor', () => {
    const doc = parseTemplate(source('- s: a', '  t: 1', '- s: &l b', '- s: *l'));
    let read = false;
    Object.defineProperty(doc.getIn(['sections', 'body', 'items', 1, 's'], true), 'anchor', {
      get: () => {
        read = true;
        return 'l';
      },
    });
    for (const op of [
      { op: 'removeKey', path: FIRST, keys: ['s'] },
      { op: 'putValue', path: FIRST, keys: ['t'], value: 2 },
      { op: 'putValue', path: FIRST, keys: ['u'], value: 3 },
      { op: 'removeKey', path: FIRST, keys: ['u'], unlessAliased: true },
      { op: 'removeItem', path: ITEMS, index: 0 },
    ] satisfies Op[]) {
      expect(applyOp(doc, op)).toEqual({ ok: true });
    }
    expect(read).toBe(false);
  });

  it('removes the alias and then the anchor', () => {
    const editor = Editor.create(SHARED_DECLARATION);
    expect(
      editor.applyAll([
        { op: 'removeItem', path: ITEMS, index: 1 },
        { op: 'removeItem', path: ITEMS, index: 0 },
      ]),
    ).toEqual({ ok: true });
    expect(editor.text()).toBe('sections:\n  body:\n    items: []\n');
  });
});

describe('a map the removal empties', () => {
  const removeF1: Op = { op: 'removeKey', path: FIRST, keys: ['bindings', 'f1'] };

  it('stays, empty, while an alias elsewhere uses it', () => {
    turns(
      source('- bindings: &b { f1: { key: a } }', '- bindings: *b'),
      removeF1,
      source('- bindings: &b {}', '- bindings: *b'),
    );
  });

  it('stays, empty, while an alias elsewhere uses its key', () => {
    turns(
      source('- &k bindings: { f1: { key: a } }', '- text: *k'),
      removeF1,
      source('- &k bindings: {}', '- text: *k'),
    );
  });

  it('goes when nobody uses its anchor', () => {
    turns(source('- text: a', '  bindings: &b { f1: { key: a } }'), removeF1, source('- text: a'));
  });

  it('stops the pruning at the shared map and prunes the ones below it', () => {
    turns(
      source('- a: { b: &m { c: { d: 1 } } }', '- a: *m'),
      { op: 'removeKey', path: FIRST, keys: ['a', 'b', 'c', 'd'] },
      source('- a: { b: &m {} }', '- a: *m'),
    );
  });
});

describe('removeKey with unlessAliased', () => {
  const prune = {
    op: 'removeKey',
    path: FIRST,
    keys: ['bindings', 'f1'],
    unlessAliased: true,
  } as const;

  it.each([
    ['the value', SHARED_DECLARATION],
    ['a part of the value', source('- bindings: { f1: { key: &d a } }', '- text: *d')],
    ['its key', source('- bindings: { &k f1: { key: a } }', '- text: *k')],
    ['the map that holds it', source('- bindings: &b { f1: { key: a } }', '- bindings: *b')],
    [
      'the map that holds it and more',
      source('- bindings: &b { f1: { key: a }, f2: { key: b } }', '- bindings: *b'),
    ],
    ['the item', source('- &i { bindings: { f1: { key: a } } }', '- *i')],
    [
      'the list of items',
      `${source('- bindings: { f1: { key: a } }').replace('items:', 'items: &all')}copy: *all\n`,
    ],
    ['the whole document', `&all\n${source('- bindings: { f1: { key: a } }')}copy: *all\n`],
  ])('leaves the document as it is when an alias elsewhere uses %s', (_what, text) => {
    const editor = Editor.create(text);
    expect(editor.apply(prune)).toEqual({ ok: true });
    expect(editor.text()).toBe(text);
  });

  it('leaves the document as it is when the keys go through an alias', () => {
    const text = source('- bindings: &b { f1: { key: a } }', '- bindings: *b', '- a: { b: *b }');
    const editor = Editor.create(text);
    expect(editor.apply({ ...prune, path: SECOND })).toEqual({ ok: true });
    expect(editor.apply({ ...prune, path: `${ITEMS}[2]`, keys: ['a', 'b', 'f1'] })).toEqual({
      ok: true,
    });
    expect(editor.text()).toBe(text);
  });

  it('removes, and prunes, when no alias elsewhere uses the value or what holds it', () => {
    turns(
      source(
        '- text: a',
        '  bindings: &b { f1: &d { key: &e a, format: *e } }',
        '- text: &t x',
        '- text: *t',
      ),
      prune,
      source('- text: a', '- text: &t x', '- text: *t'),
    );
  });

  it('removes from the document root', () => {
    const op: Op = { op: 'removeKey', keys: ['a'], unlessAliased: true };
    turns('a: 1\nb: 2\n', op, 'b: 2\n');
  });

  it('removes the alias itself', () => {
    turns(
      source('- bindings: &b { f1: 1 }', '- text: a', '  bindings: *b'),
      { ...prune, path: SECOND, keys: ['bindings'] },
      source('- bindings: &b { f1: 1 }', '- text: a'),
    );
  });

  it('still reports a key that is not there and a hop that is not a map', () => {
    const editor = Editor.create(source('- bindings: { f2: 1 }', '- bindings: a'));
    expect(editor.apply(prune)).toMatchObject({ ok: false, error: { code: 'key_not_found' } });
    expect(editor.apply({ ...prune, path: SECOND })).toMatchObject({
      ok: false,
      error: { code: 'not_a_map' },
    });
  });

  it('does not look through a list, which no key names', () => {
    const editor = Editor.create('x: &x { q: 1 }\ns: [*x]\n');
    for (const keys of [
      ['s', '0'],
      ['s', '0', 'q'],
    ]) {
      expect(editor.apply({ op: 'removeKey', keys, unlessAliased: true })).toMatchObject({
        ok: false,
        error: { code: 'not_a_map' },
      });
    }
  });

  it('refuses as before when the flag is not given', () => {
    const text = source('- bindings: &b { f1: 1 }', '- bindings: *b');
    const op: Op = { op: 'removeKey', path: SECOND, keys: ['bindings', 'f1'] };
    expect(Editor.create(text).apply(op)).toMatchObject({
      ok: false,
      error: { code: 'aliased' },
    });
  });
});

describe('editing through an alias', () => {
  const TEXT = source(
    '- &i { style: &s { fontSize: 1, box: { x: 1 } }, items: &l [ { type: text } ] }',
    '- { style: *s, items: *l }',
    '- *i',
  );
  const THIRD = `${ITEMS}[2]`;
  const at = { path: SECOND, keys: ['style', 'fontSize'] } as const;
  const value = { type: 'text' };

  it.each<[string, string, Op]>([
    ['setScalar', 'style', { op: 'setScalar', ...at, value: 2 }],
    ['setStrings', 'style', { op: 'setStrings', ...at, values: ['a'] }],
    ['putValue', 'style', { op: 'putValue', ...at, value: { a: 1 } }],
    ['removeKey', 'style', { op: 'removeKey', ...at }],
    ['renameKey', 'style', { op: 'renameKey', ...at, to: 'size' }],
    [
      'keys that go on after the alias',
      'style',
      { op: 'removeKey', path: SECOND, keys: ['style', 'box', 'x'] },
    ],
    [
      'keys of the document root',
      'body',
      { op: 'setScalar', keys: ['copy', 'body', 'type'], value: 'flow' },
    ],
    [
      'a path that ends at the alias',
      THIRD,
      { op: 'setScalar', path: THIRD, keys: ['type'], value: 'text' },
    ],
    [
      'a path that goes through the alias',
      `${SECOND}.style`,
      { op: 'removeKey', path: `${SECOND}.style.box`, keys: ['x'] },
    ],
    ['removeItem', `${SECOND}.items`, { op: 'removeItem', path: `${SECOND}.items`, index: 0 }],
    [
      'duplicateItem past the alias',
      THIRD,
      { op: 'duplicateItem', path: `${THIRD}.items`, index: 0 },
    ],
    [
      'moveItem out of an aliased list',
      `${SECOND}.items`,
      { op: 'moveItem', path: `${SECOND}.items`, from: 0, to: 0, toPath: ITEMS },
    ],
    [
      'moveItem into an aliased list',
      `${SECOND}.items`,
      { op: 'moveItem', path: ITEMS, from: 0, to: 0, toPath: `${SECOND}.items` },
    ],
    [
      'insertItem into an aliased list',
      `${SECOND}.items`,
      { op: 'insertItem', path: `${SECOND}.items`, index: 0, value },
    ],
    [
      'insertItem into a list the aliased map does not have',
      THIRD,
      { op: 'insertItem', path: `${THIRD}.cells`, index: 0, value },
    ],
    [
      'insertItem past an aliased map that has no such key',
      THIRD,
      { op: 'insertItem', path: `${THIRD}.cell.items`, index: 0, value },
    ],
    [
      'insertItem at an index past the alias',
      THIRD,
      { op: 'insertItem', path: `${THIRD}.items[0]`, index: 0, value },
    ],
  ])('names the alias when it refuses %s', (_what, alias, op) => {
    const whole = `${TEXT.replace('body:', 'body: &b')}copy: { body: *b }\n`;
    const editor = Editor.create(whole);
    expect(editor.apply(op)).toEqual({
      ok: false,
      error: {
        code: 'aliased',
        message: `${alias} is a YAML alias; edit the value it points at`,
      },
    });
    expect(editor.text()).toBe(whole);
  });

  it.each<[string, Op, string, string]>([
    [
      'a key that is missing',
      { op: 'setScalar', path: `${SECOND}.box`, keys: ['x'], value: 1 },
      'path_not_found',
      `no node at ${SECOND}.box`,
    ],
    [
      'a list that is missing',
      { op: 'removeItem', path: `${SECOND}.cell.items`, index: 0 },
      'path_not_found',
      `no node at ${SECOND}.cell.items`,
    ],
    [
      'an item that is missing',
      { op: 'insertItem', path: `${ITEMS}[9].items`, index: 0, value },
      'path_not_found',
      `no node at ${ITEMS}[9].items`,
    ],
    [
      'an index that is missing',
      { op: 'insertItem', path: `${ITEMS}[9]`, index: 0, value },
      'path_not_found',
      `no node at ${ITEMS}[9]`,
    ],
    [
      'a path to no map',
      { op: 'setScalar', path: ITEMS, keys: ['x'], value: 1 },
      'not_a_map',
      `${ITEMS} is not a map`,
    ],
    [
      'a path to no list',
      { op: 'removeItem', path: FIRST, index: 0 },
      'not_a_seq',
      `${FIRST} is not a sequence`,
    ],
    [
      'an insertion into no list',
      { op: 'insertItem', path: FIRST, index: 0, value },
      'not_a_seq',
      `${FIRST} is not a sequence`,
    ],
    [
      'keys to write through a scalar',
      { op: 'setScalar', path: FIRST, keys: ['style', 'fontSize', 'x'], value: 1 },
      'not_a_map',
      'fontSize is not a map',
    ],
    [
      'keys to remove through a scalar',
      { op: 'removeKey', path: FIRST, keys: ['style', 'fontSize', 'x'] },
      'not_a_map',
      'fontSize is not a map',
    ],
    [
      'a path through a scalar',
      { op: 'insertItem', path: `${FIRST}.style.fontSize.items`, index: 0, value },
      'not_a_map',
      `${FIRST}.style.fontSize.items parent is not a map`,
    ],
  ])('still reports %s as it is', (_what, op, code, message) => {
    const editor = Editor.create(TEXT);
    expect(editor.apply(op)).toEqual({ ok: false, error: { code, message } });
  });

  it('reports an insertion below nothing as a missing path', () => {
    const op: Op = { op: 'insertItem', path: 'items', index: 0, value };
    const missing = (path: string) => ({
      ok: false,
      error: { code: 'path_not_found', message: `no node at ${path}` },
    });
    expect(Editor.create('').apply(op)).toEqual(missing('items'));
    expect(Editor.create('cell:\n').apply({ ...op, path: 'cell.items' })).toEqual(
      missing('cell.items'),
    );
  });

  it('replaces and removes the alias itself', () => {
    const text = source('- style: &s { a: 1 }', '- style: *s', '  t: 1');
    turns(
      text,
      { op: 'setScalar', path: SECOND, keys: ['style'], value: 'x' },
      source('- style: &s { a: 1 }', '- style: x', '  t: 1'),
    );
    turns(
      text,
      { op: 'removeKey', path: SECOND, keys: ['style'] },
      source('- style: &s { a: 1 }', '- t: 1'),
    );
  });
});

describe('moving an item', () => {
  const move = (from: number, to: number): Op => ({ op: 'moveItem', path: ITEMS, from, to });
  const EARLIER = `styles:\n  s: &d { key: other }\n`;

  it('refuses to put an anchor after its alias, with or without an earlier one of that name', () => {
    refuses(SHARED_DECLARATION, move(0, 1), MOVE_REFUSED);
    refuses(EARLIER + SHARED_DECLARATION, move(0, 1), MOVE_REFUSED);
  });

  it('refuses to put an alias before its anchor when an earlier one has that name', () => {
    refuses(EARLIER + SHARED_DECLARATION, move(1, 0), MOVE_REFUSED);
  });

  it('refuses to put an anchor between an alias and the anchor of that name it uses', () => {
    refuses(source('- s: &d a', '- s: *d', '- s: &d b'), move(2, 1), MOVE_REFUSED);
  });

  it('refuses the same moves into another list', () => {
    const text = source(
      '- s: &d a',
      '- items:',
      '    - s: *d',
      '- items: # a note',
      '',
      '    []',
      '- s: &d b',
      '- s: *d',
    );
    const canonical = Editor.create(text).text();
    const into = (from: number, list: number, to: number): Op => ({
      op: 'moveItem',
      path: ITEMS,
      from,
      to,
      toPath: `${ITEMS}[${list}].items`,
    });
    refuses(canonical, into(0, 1, 1), MOVE_REFUSED);
    refuses(canonical, into(3, 1, 0), MOVE_REFUSED);
    // The empty list keeps its `[]` and its comment through the refusal.
    refuses(canonical, into(4, 2, 0), MOVE_REFUSED);
  });

  it.each([
    ['within a list', 1, undefined],
    ['into another list', 0, 'm'],
  ])(
    'leaves every byte as it was, the comment above the first entry too, %s',
    (_what, to, toPath) => {
      const list = (name: string, first: string, ...rest: string[]) =>
        [`${name}:`, '  - x: 0', '', `  # about ${name}`, `  - ${first}`, ...rest].join('\n');
      const text = [
        'styles: { s: &d 1 }',
        list('l', 's: &d a', '  - s: *d'),
        list('m', 't: 1'),
        '',
      ].join('\n');
      const editor = Editor.create(text);
      // The second entry is now the first, with a comment that is still its own.
      editor.applyAll([
        { op: 'removeItem', path: 'l', index: 0 },
        { op: 'removeItem', path: 'm', index: 0 },
      ]);
      const before = editor.text();
      expect(before).toContain('# about l');
      expect(editor.apply({ op: 'moveItem', path: 'l', from: 0, to, toPath })).toEqual(
        MOVE_REFUSED,
      );
      expect(editor.text()).toBe(before);
    },
  );

  it('moves an anchor and an alias that keep their pairs', () => {
    turns(
      source('- s: &d a', '- t: 1', '- s: *d'),
      move(0, 1),
      source('- t: 1', '- s: &d a', '- s: *d'),
    );
    turns(
      source('- t: 1', '- s: { a: &d x, b: *d }'),
      move(1, 0),
      source('- s: { a: &d x, b: *d }', '- t: 1'),
    );
    turns(EARLIER + source('- s: *d', '- t: 1'), move(0, 1), EARLIER + source('- t: 1', '- s: *d'));
  });

  it('does not read the rest of the document when what moves has no anchor', () => {
    const doc = parseTemplate(source('- s: a', '- t: 1', '- s: &l b', '- s: *l'));
    let read = false;
    Object.defineProperty(doc.getIn(['sections', 'body', 'items', 2, 's'], true), 'anchor', {
      get: () => {
        read = true;
        return 'l';
      },
    });
    expect(applyOp(doc, move(0, 1))).toEqual({ ok: true });
    expect(read).toBe(false);
  });
});

describe('duplicating an item', () => {
  const copy = (index: number): Op => ({ op: 'duplicateItem', path: ITEMS, index });

  it('gives the copy an anchor of its own, so an alias elsewhere stays with the original', () => {
    turns(
      source('- s: &d { a: 1 }', '- s: *d'),
      copy(0),
      source('- s: &d { a: 1 }', '- s: &d1 { a: 1 }', '- s: *d'),
    );
  });

  it('points the aliases inside the copy at the copy', () => {
    turns(
      source('- &i { s: &d a, t: *d, &k u: *k }', '- s: *d'),
      copy(0),
      source(
        '- &i { s: &d a, t: *d, &k u: *k }',
        '- &i1 { s: &d1 a, t: *d1, &k1 u: *k1 }',
        '- s: *d',
      ),
    );
  });

  it('keeps an alias to an anchor outside the item', () => {
    turns(
      source('- s: &d a', '- s: *d', '  t: &e b', '- *d'),
      copy(1),
      source('- s: &d a', '- s: *d', '  t: &e b', '- s: *d', '  t: &e1 b', '- *d'),
    );
    turns(source('- s: &d a', '- *d'), copy(1), source('- s: &d a', '- *d', '- *d'));
  });

  it('takes the smallest free number, in place of the one the name ends with', () => {
    turns(
      source('- s: &d2 a', '- t: &d3 b'),
      copy(0),
      source('- s: &d2 a', '- s: &d1 a', '- t: &d3 b'),
    );
    turns(
      source('- s: [ &d a, &d b, *d, &d c ]', '- t: &d2 b', '- t: &d1x5 b'),
      copy(0),
      source(
        '- s: [ &d a, &d b, *d, &d c ]',
        '- s: [ &d1 a, &d3 b, *d3, &d4 c ]',
        '- t: &d2 b',
        '- t: &d1x5 b',
      ),
    );
    turns(source('- s: &d1x5 a'), copy(0), source('- s: &d1x5 a', '- s: &d1x1 a'));
    turns(source('- s: &12 a'), copy(0), source('- s: &12 a', '- s: &1 a'));
  });

  it('does not take the name of an alias that has no anchor', () => {
    const doc = parseTemplate(source('- s: &d a', '- s: *d1'));
    expect(applyOp(doc, copy(0))).toEqual({ ok: true });
    expect(doc.getIn(['sections', 'body', 'items', 1, 's'], true)).toMatchObject({ anchor: 'd2' });
  });

  it('refuses when the item gives the name of an alias to another value further on', () => {
    refuses(
      source('- s: &d a', '- s: *d', '  t: &d b', '  u: *d'),
      copy(1),
      refused('an alias in the copy would point at another YAML anchor than in the original'),
    );
  });

  it('does not read the rest of the document when what is copied has no anchor', () => {
    const doc = parseTemplate(source('- s: a', '- s: &l b', '- s: *l'));
    let read = false;
    Object.defineProperty(doc.getIn(['sections', 'body', 'items', 1, 's'], true), 'anchor', {
      get: () => {
        read = true;
        return 'l';
      },
    });
    expect(applyOp(doc, copy(0))).toEqual({ ok: true });
    expect(read).toBe(false);
  });

  it('leaves the original alone when the copy is edited or removed', () => {
    const text = source('- s: &d { a: 1 }', '- s: *d');
    const editor = Editor.create(text);
    expect(editor.apply(copy(0))).toEqual({ ok: true });
    expect(editor.apply({ op: 'setScalar', path: SECOND, keys: ['s', 'a'], value: 9 })).toEqual({
      ok: true,
    });
    expect(editor.read(ITEMS)).toEqual([{ s: { a: 1 } }, { s: { a: 9 } }, { s: { a: 1 } }]);
    expect(editor.apply({ op: 'removeItem', path: ITEMS, index: 1 })).toEqual({ ok: true });
    expect(editor.text()).toBe(text);
  });

  // A search from 1 for each anchor, or a match tried from each digit of a
  // name, takes the square of the length: far past the time limit of a test.
  it('names the anchors of a long item in time that follows its length', () => {
    const count = 20_000;
    const digits = '1'.repeat(200_000);
    const doc = parseTemplate(`l:\n  - [ ${'&d a, '.repeat(count)}&${digits}x a, &${digits} a ]\n`);
    expect(applyOp(doc, { op: 'duplicateItem', path: 'l', index: 0 })).toEqual({ ok: true });
    expect(doc.getIn(['l', 1, count - 1], true)).toMatchObject({ anchor: `d${count}` });
  });
});

// Generated documents, with the `yaml` package's own `Alias.resolve` as the
// answer to "what does this alias point at".
describe('against the resolution of the yaml package', () => {
  const DOCUMENTS = 300;

  /** A small seeded generator, so a failure names a document to replay. */
  function numbers(seed: number): (below: number) => number {
    let state = seed;
    return (below) => {
      state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
      return (state >> 8) % below;
    };
  }

  /** A flow value of scalars, lists and maps that defines and uses the anchors
   * x, y and z, `seen` being the ones defined before it. */
  function value(next: (below: number) => number, depth: number, seen: string[]): string {
    const kind = next(depth > 2 ? 4 : 8);
    if (kind < 2 && seen.length > 0) {
      return `*${seen[next(seen.length)]}`;
    }
    let anchor = '';
    if (next(3) === 0) {
      const name = 'xyz'[next(3)];
      seen.push(name);
      anchor = `&${name} `;
    }
    if (kind < 4) {
      return `${anchor}s${next(9)}`;
    }
    const inner = () => value(next, depth + 1, seen);
    if (kind < 5) {
      return `${anchor}[ ${inner()}, ${inner()} ]`;
    }
    return kind < 7 ? `${anchor}{ a: ${inner()} }` : `${anchor}{ a: ${inner()}, b: ${inner()} }`;
  }

  function resolved(doc: Document): Map<Alias, unknown> {
    const out = new Map<Alias, unknown>();
    visit(doc, { Alias: (_key, alias) => void out.set(alias, alias.resolve(doc)) });
    return out;
  }

  /** Whether every alias still in `doc` points where it did in `before`. */
  const unmoved = (doc: Document, before: Map<Alias, unknown>) =>
    [...resolved(doc)].every(([alias, target]) => before.get(alias) === target);

  type Removal = Extract<Op, { op: 'removeItem' | 'removeKey' | 'putValue' }>;

  /** Whether the removal, done on row `index` with nothing to check it, leaves
   * every other alias where it was. */
  function harmless(text: string, op: Removal, index: number): boolean {
    const doc = parseTemplate(text);
    const before = resolved(doc);
    if (op.op === 'putValue') {
      doc.setIn(['l', index, ...op.keys], doc.createNode(op.value));
    } else {
      doc.deleteIn(['l', index, ...(op.op === 'removeKey' ? op.keys : [])]);
    }
    return unmoved(doc, before);
  }

  it('refuses exactly the removals that would move an alias', () => {
    const outcomes = { refused: 0, applied: 0, keptEmpty: 0, elsewhere: 0 };
    for (let seed = 1; seed <= DOCUMENTS; seed++) {
      const next = numbers(seed * 7919);
      const seen: string[] = [];
      const row = () => `  - { a: ${value(next, 0, seen)}, b: ${value(next, 0, seen)} }\n`;
      const text = String(parseTemplate(`l:\n${row()}${row()}${row()}${row()}`));
      const index = next(4);
      const path = `l[${index}]`;
      const key = 'ab'[next(2)];
      const ops: Removal[] = [
        { op: 'removeItem', path: 'l', index },
        { op: 'removeKey', path, keys: [key] },
        { op: 'removeKey', path, keys: [key, 'a'] },
        { op: 'removeKey', path, keys: [key, 'a', 'a'] },
        { op: 'putValue', path, keys: [key], value: { q: 1 } },
      ];
      const op = ops[seed % ops.length];
      const doc = parseTemplate(text);
      const before = resolved(doc);
      const result = applyOp(doc, op);
      const at = `${text}${JSON.stringify(op)}`;
      if (!result.ok) {
        expect(String(doc), at).toBe(text);
        if (result.error.message === REFUSED.error.message) {
          expect(harmless(text, op, index), at).toBe(false);
          outcomes.refused += 1;
        } else {
          outcomes.elsewhere += 1;
        }
        continue;
      }
      expect(harmless(text, op, index), at).toBe(true);
      expect(unmoved(doc, before), at).toBe(true);
      expect(String(parseTemplate(String(doc))), at).toBe(String(doc));
      outcomes.applied += 1;
      // An emptied map is left behind only when removing it too would move an
      // alias.
      const parent = op.op === 'removeKey' ? op.keys.slice(0, -1) : [];
      for (let depth = parent.length; depth > 0; depth--) {
        const left = ['l', index, ...parent.slice(0, depth)];
        const map = doc.getIn(left) as { items?: unknown[] } | undefined;
        if (map?.items?.length === 0) {
          doc.deleteIn(left);
          expect(unmoved(doc, before), at).toBe(false);
          outcomes.keptEmpty += 1;
          break;
        }
      }
    }
    expect(outcomes).toEqual({ refused: 49, applied: 156, keptEmpty: 2, elsewhere: 95 });
  });

  /** A canonical document with a list `l` of four items and a list `m` of two. */
  function twoLists(next: (below: number) => number): string {
    const seen: string[] = [];
    const row = () => `  - { a: ${value(next, 0, seen)}, b: ${value(next, 0, seen)} }\n`;
    return String(parseTemplate(`l:\n${row()}${row()}${row()}${row()}m:\n${row()}${row()}`));
  }

  const itemsOf = (doc: Document, list: string) => (doc.get(list) as YAMLSeq<Node>).items;

  it('refuses exactly the moves that would move an alias', () => {
    const outcomes = { refused: 0, applied: 0 };
    for (let seed = 1; seed <= DOCUMENTS; seed++) {
      const next = numbers(seed * 7919);
      const text = twoLists(next);
      const [path, toPath] = [
        ['l', 'l'],
        ['l', 'm'],
        ['m', 'l'],
      ][seed % 3];
      const from = next(path === 'l' ? 4 : 2);
      const to = next(path === 'm' ? 5 : toPath === 'l' ? 4 : 3);
      const op: Op = { op: 'moveItem', path, from, to, toPath };
      const at = `${text}${JSON.stringify(op)}`;

      const plain = parseTemplate(text);
      const plainBefore = resolved(plain);
      const [moved] = itemsOf(plain, path).splice(from, 1);
      itemsOf(plain, toPath).splice(to, 0, moved);

      const doc = parseTemplate(text);
      const before = resolved(doc);
      const result = applyOp(doc, op);
      expect(result, at).toEqual(unmoved(plain, plainBefore) ? { ok: true } : MOVE_REFUSED);
      expect(String(doc), at).toBe(result.ok ? String(plain) : text);
      expect(unmoved(doc, before), at).toBe(true);
      outcomes[result.ok ? 'applied' : 'refused'] += 1;
    }
    expect(outcomes).toEqual({ refused: 190, applied: 110 });
  });

  it('copies an item so that each alias of the copy matches its original', () => {
    const outcomes = { refused: 0, copied: 0, inside: 0, outside: 0 };
    for (let seed = 1; seed <= DOCUMENTS; seed++) {
      const next = numbers(seed * 7919);
      const text = twoLists(next);
      const index = next(4);
      const at = `${text}duplicate ${index}`;
      const doc = parseTemplate(text);
      const before = resolved(doc);
      const nodes = (row: number) => {
        const out: unknown[] = [];
        visit(itemsOf(doc, 'l')[row], { Node: (_key, node) => void out.push(node) });
        return out;
      };
      const original = nodes(index);

      // The original's aliases to a node outside it, each with the node its
      // name stands for just after the item, where the copy goes.
      const probed = parseTemplate(text);
      const probedBefore = resolved(probed);
      const inItem = new Set<unknown>();
      visit(itemsOf(probed, 'l')[index], { Node: (_key, node) => void inItem.add(node) });
      const outer = [...probedBefore].filter(
        ([alias, target]) => inItem.has(alias) && !inItem.has(target),
      );
      const drifts = outer.some(([alias, target]) => {
        const probe = new Alias(alias.source);
        itemsOf(probed, 'l').splice(index + 1, 0, probe);
        const drift = probe.resolve(probed) !== target;
        itemsOf(probed, 'l').splice(index + 1, 1);
        return drift;
      });

      const result = applyOp(doc, { op: 'duplicateItem', path: 'l', index });
      expect(result, at).toMatchObject(
        drifts ? { ok: false, error: { code: 'aliased' } } : { ok: true },
      );
      if (!result.ok) {
        expect(String(doc), at).toBe(text);
        outcomes.refused += 1;
        continue;
      }
      const after = resolved(doc);
      expect(
        [...before].every(([alias, target]) => after.get(alias) === target),
        at,
      ).toBe(true);
      const copied = nodes(index + 1);
      original.forEach((node, i) => {
        const target = before.get(node as Alias);
        if (target !== undefined) {
          const twin = original.indexOf(target);
          expect(after.get(copied[i] as Alias), at).toBe(twin < 0 ? target : copied[twin]);
          outcomes[twin < 0 ? 'outside' : 'inside'] += 1;
        }
      });
      const names = (list: unknown[]) =>
        list.flatMap((node) => (node as { anchor?: string }).anchor ?? []);
      const fresh = names(copied);
      expect(new Set(fresh).size, at).toBe(fresh.length);
      expect(
        fresh.filter((name) => text.includes(`&${name} `)),
        at,
      ).toEqual([]);
      expect(String(parseTemplate(String(doc))), at).toBe(String(doc));
      outcomes.copied += 1;
    }
    expect(outcomes).toEqual({ refused: 29, copied: 271, inside: 186, outside: 165 });
  });
});
