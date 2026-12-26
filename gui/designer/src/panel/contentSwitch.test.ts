import { Editor } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { loneExpression, type SwitchContext, switchContentOps } from './contentSwitch';
import { type ContentMode, readItemView } from './itemView';
import type { PickerOption } from './pickerModel';

const PATH = 'sections.body.items[0]';
const HEAD = 'sections:\n  body:\n    type: flow\n    items:\n      - type: text\n';

const row = (key: string): PickerOption => ({ key, label: key, sample: '' }) as PickerOption;

type Setup = Partial<SwitchContext['chips']> & { restore?: string };

function open(body: string) {
  return Editor.create(`${HEAD}${body.replace(/^/gm, '        ')}\n`);
}

function flip(session: Editor, target: ContentMode, setup: Setup = {}, path = PATH) {
  const item = session.read(path) as Record<string, unknown>;
  const view = readItemView(item);
  if (view === null) {
    throw new Error('not an item');
  }
  const { restore = '', ...chips } = setup;
  const ops = switchContentOps(path, view, target, {
    item,
    chips: { options: [], documentOptions: [], scope: null, canDeclare: true, ...chips },
    restore,
  });
  expect(session.applyAll(ops).ok).toBe(true);
}

/** The item after the switch, without its `type`. */
function switched(body: string, target: ContentMode, setup?: Setup): unknown {
  const session = open(body);
  flip(session, target, setup);
  const { type: _, ...rest } = session.read(PATH) as Record<string, unknown>;
  return rest;
}

const IN_ROW: Setup = {
  options: [row('total'), row('name')],
  documentOptions: [row('total'), row('store')],
  scope: 'items',
};

describe('loneExpression', () => {
  it('reads a text of one expression, with or without a format', () => {
    expect(loneExpression('{customer.name}')).toEqual({ name: 'customer.name', format: null });
    expect(loneExpression('{total:symbol}')).toEqual({ name: 'total', format: 'symbol' });
  });

  it.each(['{customer.name} 様', '{a}{b}', '御請求書', ''])('reads nothing from %j', (text) => {
    expect(loneExpression(text)).toBeNull();
  });
});

describe('data to text', () => {
  it.each([
    ['{ key: order.total }', '{order.total}'],
    ['{ key: order.total, format: symbol }', '{order.total:symbol}'],
    // Outside a row the two scopes are the same.
    ['{ key: total, scope: document }', '{total}'],
  ])('writes no declaration for %s', (data, text) => {
    expect(switched(`data: ${data}`, 'text')).toEqual({ text });
  });

  it.each([
    ["{ key: total, placeholder: '-' }", '{total}', { total: { key: 'total', placeholder: '-' } }],
    ["{ key: total, placeholder: '' }", '{total}', { total: { key: 'total', placeholder: '' } }],
    ['{ key: total, format: 締め日 }', '{total}', { total: { key: 'total', format: '締め日' } }],
    ['{ key: total, format: "a}{b" }', '{total}', { total: { key: 'total', format: 'a}{b' } }],
    ['{ key: 品名 }', '{f1}', { f1: { key: '品名' } }],
    [
      "{ key: 品名, scope: document, placeholder: '-', format: symbol }",
      '{f1:symbol}',
      { f1: { key: '品名', scope: 'document', placeholder: '-' } },
    ],
  ])('declares what the text cannot say of %s', (data, text, bindings) => {
    const options = [row('total')];
    expect(switched(`data: ${data}`, 'text', { options, documentOptions: options })).toEqual({
      text,
      bindings,
    });
  });

  it('keeps the document scope inside a row, under a name the row does not have', () => {
    expect(switched('data: { key: total, scope: document }', 'text', IN_ROW)).toEqual({
      text: '{total1}',
      bindings: { total1: { key: 'total', scope: 'document' } },
    });
  });

  it('reads the row value with no declaration', () => {
    expect(switched('data: { key: total }', 'text', IN_ROW)).toEqual({ text: '{total}' });
  });

  it('never resolves through a declaration, or redirects a link, that was there before', () => {
    const declared = 'bindings: { total: { key: other } }\ndata: { key: total }';
    expect(switched(declared, 'text')).toEqual({
      text: '{total1}',
      bindings: { total: { key: 'other' }, total1: { key: 'total' } },
    });
    const linked =
      "link: { url: 'https://x.test/{total}' }\ndata: { key: total, placeholder: '-' }";
    expect(switched(linked, 'text')).toEqual({
      link: { url: 'https://x.test/{total}' },
      text: '{total1}',
      bindings: { total1: { key: 'total', placeholder: '-' } },
    });
  });

  it.each([
    // The name is the key.
    ["{ key: total, placeholder: '-' }", "total: { key: total, placeholder: '-' }", '{total}'],
    // The text carries the format, so the one declared does not count.
    ['{ key: 品名, format: symbol }', 'f1: { key: 品名, format: symbol }', '{f1:symbol}'],
    ['{ key: 品名, format: symbol }', 'f1: { key: 品名, format: 締め日 }', '{f1:symbol}'],
    ['{ key: total, format: symbol }', 'total: { key: total, format: name }', '{total:symbol}'],
    ['{ key: 品名, format: 締め日 }', 'f1: { key: 品名, format: 締め日 }', '{f1}'],
    // Outside a row the two scopes are the same.
    ['{ key: 品名 }', 'f1: { key: 品名, scope: document }', '{f1}'],
    ['{ key: 品名, scope: document }', 'f1: { key: 品名 }', '{f1}'],
    // The key's own name first, then the first of the others.
    ["{ key: a, placeholder: '' }", "b: { key: a, placeholder: '' }, c: { key: a }", '{b}'],
    ['{ key: a }', 'b: { key: a }, a: { key: a }', '{a}'],
    ['{ key: 品名 }', '品 名: { key: 品名 }, g: { key: 品名 }, h: { key: 品名 }', '{g}'],
  ])('reads %s through a declaration that says the same: { %s }', (data, bindings, text) => {
    const session = open(`data: ${data}\nbindings: { ${bindings} }`);
    const before = session.read(`${PATH}.bindings`);
    flip(session, 'text');
    expect(session.read(PATH)).toEqual({ type: 'text', text, bindings: before });
  });

  it.each([
    ['{ key: 品名 }', "{ key: 品名, placeholder: '' }", '{f2}', { key: '品名' }],
    ["{ key: 品名, placeholder: '' }", '{ key: 品名 }', '{f2}', { key: '品名', placeholder: '' }],
    ['{ key: 品名 }', '{ key: 品名, format: symbol }', '{f2}', { key: '品名' }],
    ['{ key: 品名, format: 締め日 }', '{ key: 品名 }', '{f2}', { key: '品名', format: '締め日' }],
    ['{ key: 品名 }', '{ key: 住所 }', '{f2}', { key: '品名' }],
  ])('declares %s beside one that says %s', (data, declared, text, value) => {
    const session = open(`data: ${data}\nbindings: { f1: ${declared} }`);
    const f1 = session.read(`${PATH}.bindings.f1`);
    flip(session, 'text');
    expect(session.read(PATH)).toEqual({ type: 'text', text, bindings: { f1, f2: value } });
  });

  it('tells the scopes apart inside a row', () => {
    const body = 'data: { key: 品名, scope: document }\nbindings: { f1: { key: 品名 } }';
    expect(switched(body, 'text', IN_ROW)).toEqual({
      text: '{f2}',
      bindings: { f1: { key: '品名' }, f2: { key: '品名', scope: 'document' } },
    });
    const own = 'data: { key: total }\nbindings: { total: { key: total, scope: document } }';
    expect(switched(own, 'text', IN_ROW)).toEqual({
      text: '{total1}',
      bindings: { total: { key: 'total', scope: 'document' }, total1: { key: 'total' } },
    });
  });

  it('never resolves through a declaration that names no field', () => {
    const body = "data: { key: total }\nbindings: { total: { key: '' } }";
    expect(switched(body, 'text')).toEqual({
      text: '{total1}',
      bindings: { total: { key: '' }, total1: { key: 'total' } },
    });
  });

  it('writes no declaration an older engine would refuse', () => {
    const old: Setup = { ...IN_ROW, canDeclare: false, restore: 'kept' };
    const full = "data: { key: total, scope: document, placeholder: '-', format: 締め日 }";
    expect(switched(full, 'text', old)).toEqual({ text: '{total}' });
    expect(switched('data: { key: total, format: symbol }', 'text', old)).toEqual({
      text: '{total:symbol}',
    });
    expect(switched('data: { key: 品名 }', 'text', old)).toEqual({ text: 'kept' });
  });

  it('seeds the kept text when no field is bound', () => {
    expect(switched("data: { key: '' }", 'text', { restore: '{name} 様' })).toEqual({
      text: '{name} 様',
    });
    expect(switched('box: { w: 10 }', 'text')).toEqual({ box: { w: 10 }, text: '' });
  });
});

describe('text to data', () => {
  it.each([
    ['{order.total:symbol}', { key: 'order.total', format: 'symbol' }],
    ['{total}', { key: 'total' }],
    ['{name} 様', { key: '' }],
  ])('reads %s', (text, data) => {
    expect(switched(`text: '${text}'`, 'data')).toEqual({ data });
  });

  it('seeds an empty binding when there is no text', () => {
    expect(switched('box: { w: 10 }', 'data')).toEqual({ box: { w: 10 }, data: { key: '' } });
  });

  it('takes the field a declared name stands for, and drops the declaration', () => {
    const body =
      "text: '{f1}'\nbindings: { f1: { key: 品名, scope: document, format: 締め日, placeholder: '' } }";
    expect(switched(body, 'data')).toEqual({
      data: { key: '品名', scope: 'document', format: '締め日', placeholder: '' },
    });
  });

  it('prefers the inline format, and keeps the other declarations', () => {
    const body =
      "text: '{f1:symbol}'\nbindings: { f1: { key: 品名, format: name }, x: { key: y } }";
    expect(switched(body, 'data')).toEqual({
      data: { key: '品名', format: 'symbol' },
      bindings: { x: { key: 'y' } },
    });
  });

  it('keeps a declaration the link still uses', () => {
    const body =
      "text: '{f1}'\nlink: { url: 'https://x.test/{f1}' }\nbindings: { f1: { key: 品名 } }";
    expect(switched(body, 'data')).toEqual({
      data: { key: '品名' },
      link: { url: 'https://x.test/{f1}' },
      bindings: { f1: { key: '品名' } },
    });
  });

  it('keeps a declaration the link uses as its 65th expression', () => {
    const url = `https://x.test/${Array.from({ length: 64 }, (_, i) => `{k${i}}`).join('')}{f1}`;
    const body = `text: '{f1}'\nlink: { url: '${url}' }\nbindings: { f1: { key: 品名 } }`;
    expect(switched(body, 'data')).toEqual({
      data: { key: '品名' },
      link: { url },
      bindings: { f1: { key: '品名' } },
    });
  });

  it.each([
    'bindings: { f1: 3 }',
    'bindings: { f1: { key: 3 } }',
    "bindings: { f1: { key: '' } }",
    'bindings: 3',
  ])('takes the name as the key against %s', (bindings) => {
    expect(switched(`text: '{f1}'\n${bindings}`, 'data')).toMatchObject({ data: { key: 'f1' } });
  });

  it('leaves out an option that is not text', () => {
    const body = "text: '{f1}'\nbindings: { f1: { key: a, scope: 3, format: 3, placeholder: 3 } }";
    expect(switched(body, 'data')).toEqual({ data: { key: 'a' } });
    const blank = "text: '{f1}'\nbindings: { f1: { key: a, format: '' } }";
    expect(switched(blank, 'data')).toEqual({ data: { key: 'a' } });
  });

  it('never reads a declaration off the prototype', () => {
    const item = { type: 'text', text: '{f1}', bindings: Object.create({ f1: { key: 'other' } }) };
    const view = readItemView(item);
    const chips = { options: [], documentOptions: [], scope: null, canDeclare: true };
    expect(view && switchContentOps(PATH, view, 'data', { item, chips, restore: '' })).toEqual([
      { op: 'removeKey', path: PATH, keys: ['text'] },
      { op: 'setScalar', path: PATH, keys: ['data', 'key'], value: 'f1' },
    ]);
  });
});

describe('there and back', () => {
  it.each([
    '{ key: total, format: symbol }',
    "{ key: total, scope: document, placeholder: '-', format: 締め日 }",
    '{ key: 品名, format: symbol }',
  ])('returns the binding %s, one undo per switch', (data) => {
    const session = open(`data: ${data}`);
    const before = session.text();
    const item = session.read(PATH);
    flip(session, 'text', IN_ROW);
    const asText = session.text();
    flip(session, 'data', IN_ROW);
    expect(session.read(PATH)).toEqual(item);
    session.undo();
    expect(session.text()).toBe(asText);
    session.undo();
    expect(session.text()).toBe(before);
  });
});

describe('a declaration shared through a YAML anchor', () => {
  it('switches the item to data and back without a second declaration', () => {
    const own = open("text: '{f1}'\nbindings: &b { f1: { key: 品名 } }").text();
    const source = `${own}      - { type: text, text: '{f1}', bindings: *b }\n`;
    for (const at of [0, 1]) {
      const both = Editor.create(source);
      const before = both.read('sections.body.items');
      flip(both, 'data', {}, `sections.body.items[${at}]`);
      flip(both, 'text', {}, `sections.body.items[${at}]`);
      expect(both.read('sections.body.items')).toEqual(before);
    }
  });

  it.each([
    ['the declaration', ['bindings: { f1: &d { key: 品名 } }', 'bindings: { f1: *d }'], {}],
    [
      'the map of declarations',
      ['bindings: &b { f1: { key: 品名 } }', 'bindings: *b'],
      { bindings: { f1: { key: '品名' } } },
    ],
  ])('switches either item and keeps %s', (_what, [own, other], left) => {
    const text = `- type: text\n  text: '{f1}'\n  ${own}\n- type: text\n  text: '{f1}'\n  ${other}\n`;
    const list = 'sections:\n  body:\n    type: flow\n    items:\n';
    const session = Editor.create(`${list}${text.replace(/^(?=.)/gm, '      ')}`);
    const before = session.text();
    const items = 'sections.body.items';
    const bindings = { f1: { key: '品名' } };
    flip(session, 'data');
    expect(session.read(items)).toEqual([
      { type: 'text', data: { key: '品名' }, bindings },
      { type: 'text', text: '{f1}', bindings },
    ]);
    session.undo();
    expect(session.text()).toBe(before);
    flip(session, 'data', {}, `${items}[1]`);
    expect(session.read(items)).toEqual([
      { type: 'text', text: '{f1}', bindings },
      { type: 'text', data: { key: '品名' }, ...left },
    ]);
  });
});
