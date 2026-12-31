// What the panel offers for each kind of item, on an engine that supports
// everything, on one that supports nothing, and on ones that lack a single
// capability. Every answer is spelled out here, so changing where the functions
// get their answers from must leave this file as it is.

import type { StyleSurface } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { known } from '../testkit/styleKeyNames';
import { NO_MARKS } from '../text/spanRuns';
import { borderStyleChoices } from './borderStyleChoices';
import { offeredValues } from './engineSupport';
import { styleFields } from './schema/styleFields';
import { combineOffered, plainRun, spansAuthorable } from './spanConversion';
import { opacityDecorationOnly, paddingOffered } from './styleSurfaces';
import { TYPESETTING_KEYS, typesettingKeys, typesettingOptions } from './typesettingModel';
import { baselineOffered, combinedDecorationOffered, fitChoices } from './valueChoices';

type Capabilities = readonly string[] | undefined;

/** Every capability one of these functions asks for. */
const ALL = [
  'style.writingMode',
  'style.textOrientation',
  'style.textCombineUpright',
  'style.lineBreak',
  'style.textSpacingTrim',
  'style.hangingPunctuation',
  'style.writingMode.surfaces',
  'style.textCombineUpright.all',
  'style.lineBreak.strict_loose',
  'style.opacity',
  'image.opacity',
  'box.padding',
  'table.box',
  'text.spans',
  'char_grid.textAlign',
  'style.textOverflow.clip',
  'image.fit.cover_none',
  'style.borderStyle.dashed_dotted',
  'style.textDecoration.combined',
  'box.alignItems.baseline',
  'style.backgroundColor',
  'style.border',
  'style.fontWeight',
  'style.fontStyle',
] as const;
type Capability = (typeof ALL)[number];

interface Row {
  readonly name: string;
  readonly ask: (capabilities: Capabilities) => readonly string[];
  /** The answer when nothing is missing. */
  readonly all: readonly string[];
  /** The answer when the engine declares no capability. */
  readonly none: readonly string[];
  /** What leaves `all` when one capability is missing. A capability that is not
   * listed changes nothing. */
  readonly without: Partial<Readonly<Record<Capability, readonly string[]>>>;
}

/** Runs a row against every capability list. */
function check(rows: readonly Row[]) {
  describe.each(rows)('$name', ({ ask, all, none, without }) => {
    it('offers everything where no capability list is given', () => {
      expect(ask(undefined)).toEqual(all);
    });

    it('offers everything on an engine that declares every capability', () => {
      expect(ask(ALL)).toEqual(all);
    });

    it('keeps what no capability decides on an engine that declares none', () => {
      expect(ask([])).toEqual(none);
    });

    it.each(ALL)('answers an engine without %s', (missing) => {
      const answer = ask(ALL.filter((capability) => capability !== missing));
      const gone = without[missing] ?? [];
      expect({ answer, gone: all.filter((entry) => !answer.includes(entry)) }).toEqual({
        answer: all.filter((entry) => !gone.includes(entry)),
        gone,
      });
    });
  });
}

/** The keys that get a row on a style with none set. */
function rowsAt(surface: StyleSurface, vertical: boolean, capabilities: Capabilities) {
  return styleFields({ surface, own: {}, capabilities, vertical, special: [] }).map(
    (field) => field.key,
  );
}

/** The typesetting keys and the opacity that get a row on a text with spans. */
function offeredWithSpans(vertical: boolean, capabilities: Capabilities) {
  const keys = rowsAt({ kind: 'itemStyle', type: 'text', spans: true }, vertical, capabilities);
  return [...TYPESETTING_KEYS, 'opacity'].filter((key) => keys.includes(key));
}

/** What the panel offers for an item: the typesetting keys, then the opacity
 * and padding fields, and whether opacity fades the fill and border alone. */
function offered(type: string, vertical: boolean, capabilities: Capabilities) {
  return [
    ...typesettingKeys({ type, hasSpans: false, vertical }, capabilities),
    ...rowsAt({ kind: 'itemStyle', type }, vertical, capabilities).filter(
      (key) => key === 'opacity',
    ),
    ...(opacityDecorationOnly(type) ? ['opacity: fill and border only'] : []),
    ...(paddingOffered(type, capabilities) ? ['padding'] : []),
  ];
}

const ITEMS: readonly (Omit<Row, 'name' | 'ask'> & { readonly type: string })[] = [
  {
    type: 'text',
    all: [
      'writingMode',
      'textOrientation',
      'textCombineUpright',
      'lineBreak',
      'textSpacingTrim',
      'hangingPunctuation',
      'opacity',
      'padding',
    ],
    none: [],
    without: {
      'style.writingMode': ['writingMode'],
      'style.textOrientation': ['textOrientation'],
      'style.textCombineUpright': ['textCombineUpright'],
      'style.lineBreak': ['lineBreak'],
      'style.textSpacingTrim': ['textSpacingTrim'],
      'style.hangingPunctuation': ['hangingPunctuation'],
      'style.opacity': ['opacity'],
      'box.padding': ['padding'],
    },
  },
  {
    type: 'rect',
    all: ['opacity'],
    none: [],
    without: { 'style.opacity': ['opacity'] },
  },
  {
    // Its style is no `Style`; its rows say what they are offered by.
    type: 'line',
    all: [],
    none: [],
    without: {},
  },
  {
    type: 'table',
    all: [
      'writingMode',
      'textOrientation',
      'textCombineUpright',
      'lineBreak',
      'textSpacingTrim',
      'hangingPunctuation',
      'padding',
    ],
    none: [],
    without: {
      'style.writingMode': ['writingMode'],
      'style.textOrientation': ['textOrientation'],
      'style.textCombineUpright': ['textCombineUpright'],
      'style.lineBreak': ['lineBreak'],
      'style.textSpacingTrim': ['textSpacingTrim'],
      'style.hangingPunctuation': ['hangingPunctuation'],
      'style.writingMode.surfaces': ['writingMode', 'textOrientation', 'textCombineUpright'],
      'box.padding': ['padding'],
      'table.box': ['padding'],
    },
  },
  {
    type: 'page_number',
    all: [
      'writingMode',
      'textOrientation',
      'textCombineUpright',
      'lineBreak',
      'textSpacingTrim',
      'hangingPunctuation',
      'opacity',
      'padding',
    ],
    none: [],
    without: {
      'style.writingMode': ['writingMode'],
      'style.textOrientation': ['textOrientation'],
      'style.textCombineUpright': ['textCombineUpright'],
      'style.lineBreak': ['lineBreak'],
      'style.textSpacingTrim': ['textSpacingTrim'],
      'style.hangingPunctuation': ['hangingPunctuation'],
      'style.writingMode.surfaces': ['writingMode', 'textOrientation', 'textCombineUpright'],
      'style.opacity': ['opacity'],
      'box.padding': ['padding'],
    },
  },
  {
    type: 'image',
    all: ['opacity', 'padding'],
    none: [],
    without: {
      'style.opacity': ['opacity'],
      'image.opacity': ['opacity'],
      'box.padding': ['padding'],
    },
  },
  {
    type: 'container',
    all: [
      'writingMode',
      'textOrientation',
      'textCombineUpright',
      'lineBreak',
      'textSpacingTrim',
      'hangingPunctuation',
      'opacity',
      'opacity: fill and border only',
      'padding',
    ],
    none: ['opacity: fill and border only'],
    without: {
      'style.writingMode': ['writingMode'],
      'style.textOrientation': ['textOrientation'],
      'style.textCombineUpright': ['textCombineUpright'],
      'style.lineBreak': ['lineBreak'],
      'style.textSpacingTrim': ['textSpacingTrim'],
      'style.hangingPunctuation': ['hangingPunctuation'],
      'style.opacity': ['opacity'],
      'box.padding': ['padding'],
    },
  },
  { type: 'repeat', all: [], none: [], without: {} },
  { type: 'repeat_flow', all: [], none: [], without: {} },
  {
    type: 'qr_code',
    all: ['opacity', 'opacity: fill and border only', 'padding'],
    none: ['opacity: fill and border only'],
    without: { 'style.opacity': ['opacity'], 'box.padding': ['padding'] },
  },
  {
    type: 'list',
    all: ['writingMode', 'textOrientation', 'textCombineUpright', 'opacity', 'padding'],
    none: [],
    without: {
      'style.writingMode': ['writingMode'],
      'style.textOrientation': ['textOrientation'],
      'style.textCombineUpright': ['textCombineUpright'],
      'style.writingMode.surfaces': ['writingMode', 'textOrientation', 'textCombineUpright'],
      'style.textCombineUpright.all': ['textCombineUpright'],
      'style.opacity': ['opacity'],
      'box.padding': ['padding'],
    },
  },
  { type: 'page_break', all: [], none: [], without: {} },
  {
    type: 'char_grid',
    all: ['textCombineUpright', 'opacity', 'padding'],
    none: [],
    without: {
      'style.textCombineUpright': ['textCombineUpright'],
      'style.opacity': ['opacity'],
      'box.padding': ['padding'],
    },
  },
  {
    type: 'ellipse',
    all: ['opacity'],
    none: [],
    without: { 'style.opacity': ['opacity'] },
  },
  {
    type: 'checkbox',
    all: ['opacity'],
    none: [],
    without: { 'style.opacity': ['opacity'] },
  },
  { type: 'no_such_type', all: [], none: [], without: {} },
  { type: 'constructor', all: [], none: [], without: {} },
];

describe('what an item is offered, whichever way its text runs', () => {
  check(
    ITEMS.flatMap(({ type, ...row }) => [
      { ...row, name: `${type}, horizontal`, ask: (caps) => offered(type, false, caps) },
      { ...row, name: `${type}, vertical`, ask: (caps) => offered(type, true, caps) },
    ]),
  );
});

describe('what a text with spans is offered', () => {
  check([
    {
      name: 'horizontal',
      ask: (caps) => [
        ...offeredWithSpans(false, caps),
        ...(spansAuthorable(caps, false) ? ['spans'] : []),
      ],
      all: ['writingMode', 'lineBreak', 'textSpacingTrim', 'opacity', 'spans'],
      none: [],
      without: {
        'style.writingMode': ['writingMode'],
        'style.lineBreak': ['lineBreak'],
        'style.textSpacingTrim': ['textSpacingTrim'],
        'style.writingMode.surfaces': ['writingMode'],
        'style.opacity': ['opacity'],
        'text.spans': ['spans'],
      },
    },
    {
      name: 'vertical',
      ask: (caps) => [
        ...offeredWithSpans(true, caps),
        ...(spansAuthorable(caps, true) ? ['spans'] : []),
      ],
      all: [
        'writingMode',
        'textOrientation',
        'textCombineUpright',
        'lineBreak',
        'textSpacingTrim',
        'hangingPunctuation',
        'opacity',
        'spans',
      ],
      none: [],
      without: {
        'style.writingMode': ['writingMode'],
        'style.textOrientation': ['textOrientation'],
        'style.textCombineUpright': ['textCombineUpright'],
        'style.lineBreak': ['lineBreak'],
        'style.textSpacingTrim': ['textSpacingTrim'],
        'style.hangingPunctuation': ['hangingPunctuation'],
        'style.writingMode.surfaces': [
          'writingMode',
          'textOrientation',
          'textCombineUpright',
          'spans',
        ],
        'style.textCombineUpright.all': ['textCombineUpright'],
        'style.opacity': ['opacity'],
        'text.spans': ['spans'],
      },
    },
  ]);
});

const PLAIN = [plainRun('12')];
const COMBINED = [{ ...plainRun('12'), marks: { ...NO_MARKS, combine: 'all' } }];

describe('where a span is offered the toggle that sets characters upright side by side', () => {
  check([
    {
      name: 'by the direction of the text and what its spans carry',
      ask: (caps) => [
        ...(combineOffered(caps, true, PLAIN) ? ['vertical'] : []),
        ...(combineOffered(caps, true, COMBINED) ? ['vertical, one set'] : []),
        ...(combineOffered(caps, false, PLAIN) ? ['horizontal'] : []),
        ...(combineOffered(caps, false, COMBINED) ? ['horizontal, one set'] : []),
      ],
      all: ['vertical', 'vertical, one set', 'horizontal, one set'],
      none: [],
      without: {
        'style.writingMode.surfaces': ['vertical', 'vertical, one set', 'horizontal, one set'],
        'style.textCombineUpright.all': ['vertical', 'vertical, one set', 'horizontal, one set'],
      },
    },
  ]);
});

describe('the style rows of a char_grid', () => {
  check([
    {
      name: 'with vertical lines',
      ask: (capabilities) =>
        known(rowsAt({ kind: 'itemStyle', type: 'char_grid' }, true, capabilities)),
      all: [
        'fontSize',
        'fontFamily',
        'color',
        'textAlign',
        'backgroundColor',
        'borderWidth',
        'borderColor',
        'fontWeight',
        'fontStyle',
        'opacity',
        'textCombineUpright',
      ],
      none: ['fontSize', 'fontFamily', 'color'],
      without: {
        'char_grid.textAlign': ['textAlign'],
        'style.backgroundColor': ['backgroundColor'],
        'style.border': ['borderWidth', 'borderColor'],
        'style.fontWeight': ['fontWeight'],
        'style.fontStyle': ['fontStyle'],
        'style.opacity': ['opacity'],
        'style.textCombineUpright': ['textCombineUpright'],
      },
    },
  ]);
});

describe('the values of a choice', () => {
  check([
    {
      name: 'textOverflow',
      ask: (caps) => offeredValues(caps, 'TextOverflow'),
      all: ['visible', 'shrink', 'ellipsis', 'clip'],
      none: ['visible', 'shrink', 'ellipsis'],
      without: { 'style.textOverflow.clip': ['clip'] },
    },
    {
      name: 'fit',
      ask: fitChoices,
      all: ['contain', 'stretch', 'cover', 'none'],
      none: ['contain', 'stretch'],
      without: { 'image.fit.cover_none': ['cover', 'none'] },
    },
    {
      name: 'borderStyle',
      ask: borderStyleChoices,
      all: ['solid', 'double', 'dashed', 'dotted'],
      none: ['solid', 'double'],
      without: { 'style.borderStyle.dashed_dotted': ['dashed', 'dotted'] },
    },
    {
      name: 'textDecoration, an underline and a strikethrough at once',
      ask: (caps) => (combinedDecorationOffered(caps) ? ['both'] : []),
      all: ['both'],
      none: [],
      without: { 'style.textDecoration.combined': ['both'] },
    },
    {
      name: 'alignItems, baseline',
      ask: (caps) => (baselineOffered(caps) ? ['baseline'] : []),
      all: ['baseline'],
      none: [],
      without: { 'box.alignItems.baseline': ['baseline'] },
    },
    {
      name: 'writingMode',
      ask: (caps) => typesettingOptions('writingMode', caps),
      all: ['horizontal_tb', 'vertical_rl'],
      none: ['horizontal_tb', 'vertical_rl'],
      without: {},
    },
    {
      name: 'textOrientation',
      ask: (caps) => typesettingOptions('textOrientation', caps),
      all: ['mixed', 'upright'],
      none: ['mixed', 'upright'],
      without: {},
    },
    {
      name: 'textCombineUpright',
      ask: (caps) => typesettingOptions('textCombineUpright', caps),
      all: ['none', 'digits2', 'digits3', 'digits4', 'all'],
      none: ['none', 'digits2', 'digits3', 'digits4'],
      without: { 'style.textCombineUpright.all': ['all'] },
    },
    {
      name: 'textCombineUpright in a char_grid',
      ask: (caps) => typesettingOptions('textCombineUpright', caps, 'char_grid'),
      all: ['none', 'digits2', 'digits3', 'digits4'],
      none: ['none', 'digits2', 'digits3', 'digits4'],
      without: {},
    },
    {
      name: 'lineBreak',
      ask: (caps) => typesettingOptions('lineBreak', caps),
      all: ['normal', 'strict', 'loose', 'anywhere'],
      none: ['normal', 'anywhere'],
      without: { 'style.lineBreak.strict_loose': ['strict', 'loose'] },
    },
    {
      name: 'textSpacingTrim',
      ask: (caps) => typesettingOptions('textSpacingTrim', caps),
      all: ['space_all', 'normal', 'trim_start'],
      none: ['space_all', 'normal', 'trim_start'],
      without: {},
    },
    {
      name: 'hangingPunctuation',
      ask: (caps) => typesettingOptions('hangingPunctuation', caps),
      all: ['none', 'allow_end', 'force_end'],
      none: ['none', 'allow_end', 'force_end'],
      without: {},
    },
  ]);

  it.each([
    ['text', 'all'],
    ['rect', 'all'],
    ['line', 'all'],
    ['table', 'all'],
    ['page_number', 'all'],
    ['image', 'all'],
    ['container', 'all'],
    ['repeat', 'all'],
    ['repeat_flow', 'all'],
    ['qr_code', 'all'],
    ['list', 'all'],
    ['page_break', 'all'],
    ['char_grid', undefined],
    ['ellipse', 'all'],
    ['checkbox', 'all'],
    ['no_such_type', 'all'],
    ['constructor', 'all'],
  ])('lists every typesetting value for %s, a char_grid but for `all`', (type, last) => {
    expect(TYPESETTING_KEYS.map((key) => typesettingOptions(key, undefined, type))).toEqual([
      ['horizontal_tb', 'vertical_rl'],
      ['mixed', 'upright'],
      ['none', 'digits2', 'digits3', 'digits4', ...(last === undefined ? [] : [last])],
      ['normal', 'strict', 'loose', 'anywhere'],
      ['space_all', 'normal', 'trim_start'],
      ['none', 'allow_end', 'force_end'],
    ]);
  });
});
