import { describe, expect, it } from 'vitest';
import { itemTypes } from './defs';
import {
  decorationOnly,
  ignoresPadding,
  inertValues,
  notInherited,
  styleKeyCondition,
} from './effects';
import type { StyleSurface } from './styleSurface';

// Over the REAL committed catalog: each answer below is one the engine states,
// spelled out here.
const item = (type: string): StyleSurface => ({ kind: 'itemStyle', type });
const SPANS: StyleSurface = { kind: 'itemStyle', type: 'text', spans: true };
const SPAN: StyleSurface = { kind: 'spanStyle' };
const VERTICAL = { writingMode: 'vertical_rl' };

describe('styleKeyCondition', () => {
  it.each([
    ['hangingPunctuation of a text with spans', SPANS, 'hangingPunctuation', VERTICAL],
    ['hangingPunctuation of a text without', item('text'), 'hangingPunctuation', undefined],
    ['textOrientation of a text', item('text'), 'textOrientation', VERTICAL],
    ['textOrientation of a text with spans', SPANS, 'textOrientation', VERTICAL],
    ['textCombineUpright of a char_grid', item('char_grid'), 'textCombineUpright', VERTICAL],
    ['textCombineUpright of a span', SPAN, 'textCombineUpright', VERTICAL],
    // Whether the surface takes the key is a question of its own.
    ['textOrientation of an unknown item type', item('nope'), 'textOrientation', VERTICAL],
    ['writingMode', item('text'), 'writingMode', undefined],
    ['an unknown key', SPANS, 'nope', undefined],
    ['a key only an object prototype has', SPANS, 'constructor', undefined],
  ])('of %s', (_, surface, key, condition) => {
    expect(styleKeyCondition(surface, key)).toEqual(condition);
  });
});

describe('inertValues', () => {
  it.each([
    ['textCombineUpright of a char_grid', item('char_grid'), 'textCombineUpright', ['all']],
    ['textOverflow of a text with spans', SPANS, 'textOverflow', ['shrink', 'ellipsis']],
    ['textOverflow of a text without', item('text'), 'textOverflow', []],
    ['textCombineUpright of a text', item('text'), 'textCombineUpright', []],
    ['textCombineUpright of a span', SPAN, 'textCombineUpright', []],
    ['an unknown key', item('char_grid'), 'nope', []],
    ['a key only an object prototype has', item('char_grid'), 'constructor', []],
    ['an unknown item type', item('nope'), 'textCombineUpright', []],
  ])('of %s', (_, surface, key, values) => {
    expect(inertValues(surface, key)).toEqual(values);
  });
});

/** The item types on which `ask` answers something, with its answer. */
const answers = <T>(ask: (surface: StyleSurface) => readonly T[]) =>
  itemTypes()
    .map((type) => [type, ask(item(type))] as const)
    .filter(([, answer]) => answer.length > 0);

describe('decorationOnly', () => {
  it('names the opacity of a container and of a QR code', () => {
    expect(answers(decorationOnly)).toEqual([
      ['container', ['opacity']],
      ['qr_code', ['opacity']],
    ]);
  });

  it('names nothing on a span, a text with spans and an unknown item type', () => {
    for (const surface of [SPAN, SPANS, item('nope'), item('constructor')]) {
      expect(decorationOnly(surface)).toEqual([]);
    }
  });
});

describe('notInherited', () => {
  it('names the size and the alignment of a char_grid', () => {
    expect(answers(notInherited)).toEqual([['char_grid', ['fontSize', 'textAlign']]]);
  });

  it('names nothing on a span, a text with spans and an unknown item type', () => {
    for (const surface of [SPAN, SPANS, item('nope'), item('constructor')]) {
      expect(notInherited(surface)).toEqual([]);
    }
  });
});

describe('ignoresPadding', () => {
  it('is true of a rectangle and the two form marks alone', () => {
    expect(itemTypes().filter((type) => ignoresPadding(item(type)))).toEqual([
      'rect',
      'ellipse',
      'checkbox',
    ]);
  });

  it('is false for a span, a text with spans and an unknown item type', () => {
    for (const surface of [SPAN, SPANS, item('nope'), item('constructor')]) {
      expect(ignoresPadding(surface)).toBe(false);
    }
  });
});
