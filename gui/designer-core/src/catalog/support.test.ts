import { describe, expect, it } from 'vitest';
import type { StyleSurface } from './styleSurface';
import { keyNeeds, styleKeyNeeds, surfaceNeeds, valueNeeds } from './support';

// Over the REAL committed catalog: each capability below is one the engine
// states, spelled out here.
const item = (type: string): StyleSurface => ({ kind: 'itemStyle', type });
const SPANS: StyleSurface = { kind: 'itemStyle', type: 'text', spans: true };
const SPAN: StyleSurface = { kind: 'spanStyle' };

describe('surfaceNeeds', () => {
  it.each([
    ['an image', item('image'), 'opacity', ['image.opacity']],
    ['a char_grid', item('char_grid'), 'textAlign', ['char_grid.textAlign']],
    ['a table', item('table'), 'writingMode', ['style.writingMode.surfaces']],
    ['a table', item('table'), 'textCombineUpright', ['style.writingMode.surfaces']],
    ['a page number', item('page_number'), 'textOrientation', ['style.writingMode.surfaces']],
    [
      'a list',
      item('list'),
      'textCombineUpright',
      ['style.textCombineUpright.all', 'style.writingMode.surfaces'],
    ],
    ['a text with spans', SPANS, 'writingMode', ['style.writingMode.surfaces']],
    [
      'a text with spans',
      SPANS,
      'textCombineUpright',
      ['style.textCombineUpright.all', 'style.writingMode.surfaces'],
    ],
    [
      'a span',
      SPAN,
      'textCombineUpright',
      ['style.textCombineUpright.all', 'style.writingMode.surfaces'],
    ],
  ])('names what %s needs for a key it came to take later', (_, surface, key, needs) => {
    expect(surfaceNeeds(surface, key)).toEqual(needs);
  });

  it.each([
    ['a key the item took from the start', item('text'), 'writingMode'],
    ['a key a container took from the start', item('container'), 'textCombineUpright'],
    ['a key without a capability', item('image'), 'fontSize'],
    ['a text that says it holds no spans', { ...SPANS, spans: false } as const, 'writingMode'],
    ['a key of a text with spans that the spans do not change', SPANS, 'opacity'],
    ['an unknown key', item('image'), 'nope'],
    ['a key only an object prototype has', item('image'), 'constructor'],
    ['an unknown item type', item('nope'), 'opacity'],
    [
      'an unknown item type with spans',
      { kind: 'itemStyle', type: 'nope', spans: true },
      'opacity',
    ],
    ['a type only an object prototype has', item('constructor'), 'opacity'],
  ] as const)('names nothing for %s', (_, surface, key) => {
    expect(surfaceNeeds(surface, key)).toEqual([]);
  });
});

describe('styleKeyNeeds', () => {
  it.each([
    ['the key alone', item('text'), 'opacity', ['style.opacity']],
    ['the key and the item', item('image'), 'opacity', ['style.opacity', 'image.opacity']],
    ['the item alone', item('char_grid'), 'textAlign', ['char_grid.textAlign']],
    [
      'the key and the spans',
      SPANS,
      'textOrientation',
      ['style.textOrientation', 'style.writingMode.surfaces'],
    ],
    [
      'the key and a list',
      item('list'),
      'textCombineUpright',
      ['style.textCombineUpright', 'style.textCombineUpright.all', 'style.writingMode.surfaces'],
    ],
    // Whether the surface takes the key is a question of its own.
    ['the key, on an item that does not take it', item('line'), 'opacity', ['style.opacity']],
    ['the key, on an unknown item type', item('nope'), 'opacity', ['style.opacity']],
    ['nothing: the first engine took the key', item('text'), 'fontSize', []],
    ['nothing: an unknown key', item('text'), 'nope', []],
    ['nothing: a key only an object prototype has', item('text'), 'constructor', []],
  ])('names the capabilities of %s', (_, surface, key, needs) => {
    expect(styleKeyNeeds(surface, key)).toEqual(needs);
  });
});

describe('keyNeeds', () => {
  it.each([
    ['OptBox', 'padding', ['box.padding']],
    ['OptBox', 'columnSpan', ['grid.span']],
    ['OptBox', 'w', []],
    ['OptBox', 'nope', []],
    ['Nope', 'padding', []],
    ['OptBox', 'constructor', []],
    // The default text style of a document is as old as `defaults` itself.
    ['TemplateDefaults', 'style', []],
  ])('of %s, %s', (shape, key, needs) => {
    expect(keyNeeds(shape, key)).toEqual(needs);
  });
});

describe('valueNeeds', () => {
  it.each([
    ['LineBreak', 'strict', ['style.lineBreak.strict_loose']],
    ['LineBreak', 'loose', ['style.lineBreak.strict_loose']],
    ['TextOverflow', 'clip', ['style.textOverflow.clip']],
    ['TextCombineUpright', 'all', ['style.textCombineUpright.all']],
    ['TextDecoration', 'underline line_through', ['style.textDecoration.combined']],
    ['BorderStyleKind', 'dashed', ['style.borderStyle.dashed_dotted']],
    ['ImageFit', 'cover', ['image.fit.cover_none']],
    ['AlignItems', 'baseline', ['box.alignItems.baseline']],
    ['LineBreak', 'normal', []],
    ['LineBreak', 'nope', []],
    ['LineBreak', 'constructor', []],
    ['WritingMode', 'vertical_rl', []],
    ['Nope', 'strict', []],
    ['constructor', 'name', []],
  ])('of %s, %s', (choice, value, needs) => {
    expect(valueNeeds(choice, value)).toEqual(needs);
  });
});
