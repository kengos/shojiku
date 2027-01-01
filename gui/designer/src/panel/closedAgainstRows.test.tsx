// What a closed section says, held against the rows it opens onto: a value with a row
// is never left out, and is named by the row's own label and words, or by a word this
// file lists; and what the field of a value holds is in it word for word, whether the
// key has an effect or not. Every key, value and engine is tried on what the panel draws
// from: the sections (`styleTab`, `tableClosedSections`, `closedSummary`) and one real
// row each. The last block tries a few of them on the panel itself, so that both are what
// is on the screen. The words are Japanese: a spelling of the file is then seen by its
// letters.
//
// The style of a frame, a column and a header group has no closed section, only a
// disclosure that counts its keys.

import {
  type CatalogField,
  type FieldSpec,
  type ReadFn,
  type StyleSurface,
  surfaceFields,
  surfaceKeys,
} from '@shojiku/designer-core';
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { type EditorController, useEditor } from '../editor/useEditor';
import { I18nProvider, useI18n } from '../i18n/context';
import { addCatalogKey, restoreCatalog } from '../testkit/catalogRelease';
import { flowDocument, ITEM } from '../testkit/entryTable/entry';
import { WIRE_ITEM_TYPES } from '../testkit/itemTypes';
import { sizeLimitRows } from './boxKeyRows';
import { boxTarget } from './boxTarget';
import { closedSummary } from './closedSummary';
import { PropertyPanel } from './PropertyPanel';
import { StyleChips } from './ruleStyleChips';
import { COMPOSITES } from './schema/composites';
import { type KeyRowChoice, type KeyRowList, keyRowList } from './schema/keyRowList';
import { SchemaFields } from './schema/SchemaFields';
import { type StyleRows, styleRows } from './schema/styleRows';
import { wholeStyleParts } from './styleSectionSummary';
import { styleTab } from './styleTab';
import {
  type ClosedTable,
  closedBand,
  closedEmpty,
  closedPages,
  closedRows,
  closedStyle,
} from './tableClosedSections';
import { minHeightRow, stripeRows, TABLE_KEY_ROWS, tableFillRow } from './tableKeyRows';

afterEach(restoreCatalog);

const Japanese = ({ children }: { readonly children: ReactNode }) => (
  <I18nProvider locale="ja">{children}</I18nProvider>
);
const i18n = renderHook(() => useI18n(), { wrapper: Japanese }).result.current;

const UNSET = '指定なし';
const UNSHOWN = 'この画面では表示も変更もできない値が設定されています。';
const SIDES = '上下左右で別々の枠線が設定されています。この画面では変更できません。';

/** What one row says. */
interface RowSays {
  readonly label: string;
  /** That its value cannot be shown. */
  readonly unshown?: string;
  /** Its value: what the field holds with its unit, or the text in place of one. */
  readonly said: string;
  /** It is a list of choices. */
  readonly list: boolean;
  /** It is the value in words, in place of a field: the key has no effect here. */
  readonly inWords?: boolean;
}

/** One drawn row (`data-field-row`), read off its elements. */
function rowSays(row: Element): RowSays {
  const label = row.querySelector('[id$="-label"]')?.textContent as string;
  const unshown = [UNSHOWN, SIDES].find((sentence) => row.textContent?.includes(sentence));
  const select = row.querySelector('select');
  if (select !== null) {
    return { label, unshown, said: select.selectedOptions[0].textContent as string, list: true };
  }
  const boxes = Array.from(row.querySelectorAll<HTMLInputElement>('label > input'));
  if (boxes.length > 0) {
    // The lines of a text: the names of the boxes that are ticked.
    const ticked = boxes.filter(({ checked }) => checked);
    const said = ticked.map((box) => box.parentElement?.textContent).join('・');
    return { label, unshown, said, list: false };
  }
  const input = row.querySelector('input');
  if (input === null) {
    const group = row.querySelector('[role="group"]') as Element;
    const text = group.textContent as string;
    const inWords = group.querySelector('button') === null;
    // A colour is named too; the file has the code.
    const said = inWords ? text : (/#[0-9a-f]{6}/i.exec(text)?.[0] ?? text);
    return { label, unshown, said, list: false, inWords };
  }
  if (input.type === 'checkbox') {
    return { label, unshown, said: input.checked ? 'オン' : 'オフ', list: false };
  }
  const unit = /^-?\d+(\.\d+)?$/.test(input.value) ? input.nextElementSibling?.textContent : '';
  return { label, unshown, said: `${input.value}${unit ?? ''}`, list: false };
}

/** The words a section has of its own for a value, by key and value as JSON. */
type ShortWords = Readonly<Record<string, Readonly<Record<string, string>>>>;

const SIZES = {
  '0.5': '0.5pt',
  '4.5': '4.5pt',
  '9': '9pt',
  '1000': '1000pt',
  '"4"': '4pt',
};
const POINTS = { ...SIZES, '0': '0pt' };
const LENGTHS = {
  ...SIZES,
  '"4mm"': '4mm',
  '"4.0mm"': '4.0mm',
  '"5%"': '5%',
  '"50%"': '50%',
  '"2em"': '2em',
};
const RED = '"#ff0000"';
const CAPITAL_RED = '"#FF0000"';

const STYLE_WORDS: ShortWords = {
  fontSize: LENGTHS,
  fontFamily: {
    '0': '0',
    '0.5': '0.5',
    '9': '9',
    '-5': '-5',
    '1e+21': '1e+21',
    '"abc"': 'abc',
    '"wavy"': 'wavy',
    '"4mm"': '4mm',
    '"50%"': '50%',
    [RED]: '#ff0000',
    '" a "': ' a ',
  },
  color: { [RED]: '文字 #ff0000', [CAPITAL_RED]: '文字 #FF0000' },
  backgroundColor: { [RED]: '背景 #ff0000', [CAPITAL_RED]: '背景 #FF0000' },
  // By hand from what the field holds: a percentage of one decimal at most.
  opacity: {
    '0': '0%',
    '0.005': '0.5%',
    '0.0625': '6.3%',
    '0.3333': '33.3%',
    '0.5': '50%',
    '"0.5"': '50%',
    '0.6667': '66.7%',
    '0.9999': '100%',
    '1': '100%',
  },
  textDecoration: {
    '"none"': '下線・取り消し線 なし',
    '"underline"': '下線',
    '"line_through"': '取り消し線',
    '"underline line_through"': '下線・取り消し線',
    '"line_through underline"': '下線・取り消し線',
    '" underline "': '下線',
    '"underline  line_through"': '下線・取り消し線',
  },
  textCombineUpright: {
    '"none"': 'しない',
    '"all"': '全体を1字分に',
    '{"digits":2}': '2桁まで',
    '"digits2"': '2桁まで',
    '{"digits":0}': 'digits0',
    '{"digits":99}': 'digits99',
  },
};
const MARK_WORDS: ShortWords = {
  ...STYLE_WORDS,
  borderWidth: POINTS,
  borderColor: { [RED]: '#ff0000', [CAPITAL_RED]: '#FF0000' },
};
const LINE_WORDS: ShortWords = {
  width: POINTS,
  color: { [RED]: '#ff0000', [CAPITAL_RED]: '#FF0000' },
  opacity: STYLE_WORDS.opacity,
};

/** Values no key was made for, and one of each kind, tried on every key. */
const VALUES: readonly unknown[] = [
  ...['', ' ', 'abc', 'wavy', 'a\nb', '4mm', '50%', '#ff0000'],
  ...[true, false, 0, 0.5, 9, -5, 1e21],
  ...[{ top: 1 }, { digits: 2 }, [1]],
];

const MEASURES = ['4.0mm', ' 4mm ', '04', '4', 4.5, '5%', '2em', 1000, 1000001];
/** The values of the types that have an editor of their own, by its name. */
const COMPOSITE_VALUES: Readonly<Record<string, readonly unknown[]>> = {
  TextDecoration: [' underline ', 'underline  line_through', 'overline', ' none '],
  TextCombineUpright: [{ digits: 0 }, { digits: 99 }, 'digits2', 'none', 'all'],
  ImageFit: ['cover', ' cover ', 'Cover'],
};
/** More values for the keys of one kind: ones whose field holds another text than the
 * file, ones the field cannot hold, and those on either side of that line. A kind that
 * is added has to get its own here before this file compiles. */
const KIND_VALUES: Readonly<Record<FieldSpec['kind'], readonly unknown[]>> = {
  percent: [0.3333, 0.6667, 0.0625, 0.005, 0.9999, 1, 2, -0.5, '0.5', '40%', 1e-7],
  length: MEASURES,
  number: MEASURES,
  color: ['#FF0000', '#f00', 'red'],
  enum: [' center ', 'Center'],
  boolean: ['true', 1],
  text: [' a '],
  ref: [' a '],
  composite: Object.values(COMPOSITE_VALUES).flat(),
  // Beside those of its one-value arm.
  sides: [{ top: 1, left: 2 }],
  map: [{ a: 1 }],
  opaque: [['a']],
};
function valuesFor({ spec }: CatalogField): readonly unknown[] {
  const oneValue = spec.kind === 'sides' ? KIND_VALUES[spec.scalar.kind] : [];
  return [...VALUES, ...KIND_VALUES[spec.kind], ...oneValue];
}

it('has values for each type with an editor of its own', () => {
  expect(Object.keys(COMPOSITE_VALUES).sort()).toEqual([...COMPOSITES.keys()].sort());
});

/** The keys of `surface` with the values each names: the choices of a list, and those
 * of the one list that also takes a map. */
function keysOf(
  surface: StyleSurface,
): readonly { field: CatalogField; choices: readonly string[] }[] {
  const plain = surfaceFields(surface, new Set());
  return surfaceFields(surface, COMPOSITES).map((field, index) => {
    const { spec } = plain[index];
    const scalar = spec.kind === 'sides' ? spec.scalar : spec;
    const named = field.key === 'textCombineUpright' ? ['none', 'all'] : [];
    return { field, choices: scalar.kind === 'enum' ? scalar.values : named };
  });
}

/** What the closed section has to say of the one value a row has: of one the row cannot
 * show its label and, in short, why. */
function expected(row: RowSays, field: CatalogField, value: unknown, words: ShortWords): string {
  // A text in a key of choices is a choice too, one the engine does not know included.
  const { kind } = field.spec;
  const choice =
    row.list ||
    (typeof value === 'string' && (kind === 'enum' || field.key === 'textCombineUpright'));
  const short = words[field.key]?.[JSON.stringify(value)];
  // A word of the section's own has the row's in it, where the row says its value so.
  const agrees = !row.inWords || short?.includes(row.said);
  return (
    unshownAs(row) ??
    (agrees ? short : undefined) ??
    (choice ? row.said : `${row.label} ${row.said}`)
  );
}

const unshownAs = ({ label, unshown }: RowSays) =>
  unshown && `${label}${unshown === SIDES ? '（辺ごと）' : '（表示できない値）'}`;
const isUnshown = (part: string) => /.（(辺ごと|表示できない値)）$/.test(part);

type Keys = readonly string[];
/** What is said of a style, and the keys of it that have a row. */
type PartsOf = (style: object) => { readonly parts: readonly string[]; readonly rows: Keys };

/** What `partsOf` says of the keys a style sets, and not of an empty one. */
function toldBy(partsOf: PartsOf): (style: object) => readonly string[] {
  const unset = partsOf({}).parts;
  return (style) => partsOf(style).parts.filter((part) => !unset.includes(part));
}

/** What the keys of a place are tried with. */
interface Settings {
  /** The keys that have a row. */
  readonly drawn: Keys;
  /** A style with one of them each, of a value its row can show. */
  readonly shown: readonly object[];
}
function settingsOf(keys: ReturnType<typeof keysOf>, partsOf: PartsOf): Settings {
  const told = toldBy(partsOf);
  const drawn = keys.filter(({ field: { key } }) => partsOf({ [key]: [1] }).rows.includes(key));
  const shown = drawn.flatMap(({ field, choices }) => {
    const style = [...choices, ...valuesFor(field)]
      .map((value) => ({ [field.key]: value }))
      .find((one) => told(one).length > 0 && !told(one).some(isUnshown));
    return style === undefined ? [] : [style];
  });
  return { drawn: drawn.map(({ field }) => field.key), shown };
}

/** What of two settings is not said as it is of each alone, where the first is `key` with
 * a value its row cannot show and the second another key with a value of any kind: each
 * such value is one part, and no part is a sentence. Two such values are tried once, with
 * the key that comes first. Nothing for a key without a row. */
function lostBeside(key: string, { drawn, shown }: Settings, partsOf: PartsOf): unknown[] {
  if (!drawn.includes(key)) {
    return [];
  }
  const told = toldBy(partsOf);
  const others = drawn.slice(drawn.indexOf(key) + 1).map((other) => ({ [other]: { top: 1 } }));
  const besides = [
    ...shown.filter((one) => !(key in one)).map((beside) => ({ beside, count: 1 })),
    ...others.map((beside) => ({ beside, count: 2 })),
  ];
  const lost: unknown[] = [];
  for (const unshown of [{ [key]: [1] }, { [key]: { top: 1 } }]) {
    for (const { beside, count } of besides) {
      const { parts } = partsOf({ ...unshown, ...beside });
      const missing = [...told(beside), ...told(unshown)].filter((part) => !parts.includes(part));
      const sentences = parts.filter((part) => part.includes(UNSHOWN) || part.includes(SIDES));
      if (missing.length + sentences.length > 0 || parts.filter(isUnshown).length !== count) {
        lost.push({ unshown, beside, parts, missing });
      }
    }
  }
  return lost;
}
/** The cases of a place, one per key: all of them in one take seconds. `most`: fewer keys
 * than have a value to try beside the others. */
function besideCases(keys: ReturnType<typeof keysOf>, partsOf: PartsOf, most: number) {
  let settings: Settings;
  beforeAll(() => {
    settings = settingsOf(keys, partsOf);
  });
  it('has rows with values to try beside each other', () => {
    expect(settings.shown.length).toBeGreaterThan(most);
  });
  it.each(keys.map(({ field }) => field.key))('says the others beside a %s', (key) => {
    expect(lostBeside(key, settings, partsOf)).toEqual([]);
  });
}

/** The one row of `list` with a value, as it is drawn. */
function drawnRow({ fields, values, context }: KeyRowList): RowSays {
  const holder = document.createElement('div');
  holder.innerHTML = renderToStaticMarkup(
    <Japanese>
      <SchemaFields fields={fields} values={values} context={context} onEdit={() => {}} />
    </Japanese>,
  );
  return rowSays(holder.querySelector('[data-field-row]') as Element);
}

/** What the field of the one key of `list` holds, where the key has an effect: the row's
 * own field, or the one it would have. `''` where the row or that field cannot show the
 * value. */
function heldBy({ fields, ...list }: KeyRowList, row: RowSays): string {
  if (row.unshown === undefined && !row.inWords) {
    return row.said;
  }
  const held = drawnRow({ ...list, fields: fields.map((one) => ({ ...one, editable: true })) });
  return held.unshown === undefined ? held.said : '';
}

const readOf =
  (node: unknown): ReadFn =>
  (path) =>
    path === ITEM ? node : undefined;

const TABLE_STYLE: StyleSurface = { kind: 'itemStyle', type: 'table' };
/** The keys an engine needs to take a style on an item at all. */
const PLACES = ['table.style', 'style.shapes.unified'];
const EVERY = Array.from(
  new Set([
    ...PLACES,
    ...[{ kind: 'style' } as const, TABLE_STYLE].flatMap((surface) =>
      surfaceFields(surface, new Set()).flatMap(({ needs }) => needs),
    ),
  ]),
);
/** The engines a value of `field` is tried on, by the keys each has. */
const ENGINES: Readonly<Record<string, (field: CatalogField) => readonly string[] | undefined>> = {
  'every key': () => undefined,
  'no key': () => [],
  'the border alone': () => [...PLACES, 'style.border'],
  'every key but the one': ({ needs }) => EVERY.filter((key) => !needs.includes(key)),
};

/** What the rows of the style of an item are made from. */
const styled = (type: string, style: object, capabilities?: readonly string[]) => ({
  controller: { read: readOf({ type, style }) } as EditorController,
  path: ITEM,
  view: { type },
  capabilities,
  fontFamilies: [],
});

describe('a section of the decoration tab', () => {
  const surface = (type: string): StyleSurface =>
    type === 'line' ? { kind: 'lineStyle' } : { kind: 'style' };
  const ofItem = (type: string): StyleSurface =>
    type === 'line' ? surface(type) : { kind: 'itemStyle', type };
  const tab = (type: string, style: object, capabilities?: readonly string[]) =>
    styleTab(i18n, styled(type, style, capabilities));
  const wordsOf = (type: string) =>
    type === 'line'
      ? LINE_WORDS
      : ['ellipse', 'checkbox'].includes(type)
        ? MARK_WORDS
        : STYLE_WORDS;

  const TYPES = WIRE_ITEM_TYPES.filter((type) => surfaceKeys(ofItem(type)).length > 0);

  /** What the picture of a table's border always says, before the words of the rows. */
  const GRID = '罫線 0.5pt（標準）';
  const ofRows = (type: string, summary: string) => {
    const [first, ...others] = summary.split('・');
    return type === 'table' && first === GRID && others.length > 0 ? others.join('・') : summary;
  };

  /** Every value of `keys` on an item of `type`, on one engine: what is said of one that
   * its row does not say, and how many were tried. */
  function compare(
    engine: string,
    type: string,
    keys: ReturnType<typeof keysOf>,
    short: ShortWords,
  ) {
    const wrong: unknown[] = [];
    let tried = 0;
    for (const { field, choices } of keys) {
      const capabilities = ENGINES[engine](field);
      for (const value of [...valuesFor(field), ...choices]) {
        const { rows, sections } = tab(type, { [field.key]: value }, capabilities);
        for (const { fields, ...section } of sections) {
          const summary = ofRows(type, section.summary);
          const mine = fields.filter(({ key }) => key === field.key);
          // Not asked of `setRows`: the summary is made from what that answers.
          if (mine.length === 0) {
            continue;
          }
          tried += 1;
          const row = drawnRow({ ...rows, fields: mine });
          const said = expected(row, field, value, short);
          if (summary !== said) {
            wrong.push({ key: field.key, value, capabilities, summary, said });
          }
          const held = heldBy({ ...rows, fields: mine }, row);
          if (!summary.includes(held)) {
            wrong.push({ key: field.key, value, capabilities, summary, held });
          }
          // A choice of the panel, or on and off, is never as the file spells it.
          const spelt = typeof value === 'boolean' || choices.includes(value as string);
          const spaced = typeof value === 'string' && value !== value.trim();
          if ((!spaced && summary !== summary.trim()) || (spelt && /[a-z]/.test(summary))) {
            wrong.push({ key: field.key, value, capabilities, summary });
          }
        }
      }
    }
    return { wrong, tried };
  }

  /** The keys the picture of the border has on some engines, and the fill of a table,
   * which is a row of another section. */
  const elsewhere = (type: string, key: string) =>
    key.startsWith('border')
      ? key !== 'borderRadius'
      : type === 'table' && key === 'backgroundColor';

  const CASES = TYPES.flatMap((type) => Object.keys(ENGINES).map((engine) => [type, engine]));
  // A case per key: all of them in one take seconds.
  describe.each(CASES)('of a %s on an engine with %s', (type, engine) => {
    const keys = keysOf(surface(type));
    it.each(keys.map((one) => [one.field.key, one] as const))(
      'says each %s as its row does',
      (key, one) => {
        const { wrong, tried } = compare(engine, type, [one], wordsOf(type));
        expect(wrong).toEqual([]);
        if (!elsewhere(type, key)) {
          expect(tried).toBeGreaterThanOrEqual(VALUES.length);
        }
      },
    );
  });

  describe.each(CASES.filter(([, engine]) => ['every key', 'no key'].includes(engine)))(
    'of a %s on an engine with %s with a value it cannot show',
    (type, engine) => {
      const keys = keysOf(surface(type));
      const capabilities = ENGINES[engine](keys[0].field);
      const partsOf: PartsOf = (style) => {
        const { sections } = tab(type, style, capabilities);
        return {
          parts: sections.flatMap(({ summary }) => summary.split('・')),
          rows: sections.flatMap(({ fields }) => fields.map(({ key }) => key)),
        };
      };
      besideCases(keys, partsOf, 1);
    },
  );

  // The kinds that no key of a style has today.
  it.each([
    ['a number without a unit', { type: 'number' }],
    ['a switch', { type: 'boolean' }],
    ['a text', { type: 'string' }],
    ['a name', { type: 'string', 'x-shojiku-ref': 'format' }],
  ])('says %s the engine has added since as its row does', (_kind, node) => {
    addCatalogKey(['LineStyle'], 'GLOW', { ...node, 'x-shojiku-capability': 'style.glow' });
    const added = keysOf({ kind: 'lineStyle' }).filter(({ field }) => field.key === 'GLOW');
    for (const engine of Object.keys(ENGINES)) {
      const { wrong, tried } = compare(engine, 'line', added, {});
      expect(wrong).toEqual([]);
      expect(tried).toBeGreaterThanOrEqual(VALUES.length);
    }
  });

  it.each(TYPES)('of a %s with nothing set says so', (type) => {
    const said = tab(type, {}).sections.map(({ summary }) => summary);
    expect(new Set(said)).toEqual(new Set(type === 'table' ? [UNSET, GRID] : [UNSET]));
  });

  it('says a key the engine has added since', () => {
    addCatalogKey(['LineStyle'], 'glow', { type: 'number', 'x-shojiku-value-kind': 'points' });
    addCatalogKey(['LineStyle'], 'halo', { type: 'string' });
    const { sections } = tab('line', { width: 2, glow: 3, halo: 'wide' });
    expect(sections[0].summary).toBe('2pt・glow 3pt・halo wide');
  });
});

describe('a section of a table', () => {
  const WORDS: ShortWords = {
    cellPadding: {
      '0': '余白 0pt',
      '0.5': '余白 0.5pt',
      '4.5': '余白 4.5pt',
      '9': '余白 9pt',
      '1000': '余白 1000pt',
      '1000001': '余白 1000001pt',
      '"4"': '余白 4pt',
      '1e+21': '余白 1e+21',
    },
    autoPageBreak: { true: '行を次のページに続ける' },
    repeatHeader: { true: '見出し行をくり返す' },
    keepTogether: { true: '途中で分けない' },
    emptyBehavior: {
      '"abc"': '0件：abc',
      '"wavy"': '0件：wavy',
      '"4mm"': '0件：4mm',
      '"50%"': '0件：50%',
      '"a\\nb"': '0件：a\nb',
      [RED]: '0件：#ff0000',
      '" center "': '0件： center ',
      '"Center"': '0件：Center',
      '"collapse"': '0件：表ごと表示しない',
      '"reserve"': '0件：見出し行だけ表示する',
    },
    mergeEmptyCells: { true: '空のセル：左と結合', false: '空のセル：結合しない' },
    visuallyHidden: { true: '見出し行を表示しない' },
  };
  /** What a section says of a key that is not set. */
  const UNSET_WORDS: Readonly<Record<string, string>> = {
    cellPadding: '余白 4pt',
    autoPageBreak: '行を次のページに続ける',
    repeatHeader: '見出し行をくり返す',
    emptyBehavior: '0件：表ごと表示しない',
    mergeEmptyCells: '空のセル：結合しない',
  };
  /** The words the section has where the engine or the place takes the key; elsewhere it
   * says what the row says. */
  const offered = (key: string, where: string, capabilities: readonly string[] | undefined) => {
    const needs: Readonly<Record<string, string>> = {
      keepTogether: 'table.keepTogether',
      mergeEmptyCells: 'table.mergeEmptyCells',
      visuallyHidden: 'table.header.visuallyHidden',
    };
    const has = capabilities === undefined || !(key in needs) || capabilities.includes(needs[key]);
    return has && where !== 'block';
  };
  const fillRow = (style: object, capabilities?: readonly string[]) =>
    tableFillRow(i18n.t, styled('table', style, capabilities));
  /** No style of the banded rows. */
  const stripes = (capabilities?: readonly string[]) =>
    stripeRows(i18n.t, styled('table', {}, capabilities));
  const closedLook = (table: ClosedTable) =>
    closedStyle(table, fillRow({}, table.capabilities), stripes(table.capabilities));
  type Section = readonly [
    where: string,
    keys: readonly string[],
    closed: (table: ClosedTable) => string,
    choice: KeyRowChoice,
  ];
  const PAGES = ['autoPageBreak', 'repeatHeader', 'keepTogether'];
  const SECTIONS: readonly Section[] = [
    ['rows', ['cellPadding'], closedRows, TABLE_KEY_ROWS.rows(ITEM)],
    ['pages', PAGES, (it) => closedPages(it, 'flow'), TABLE_KEY_ROWS.pages(ITEM, 'flow')],
    ['block', PAGES, (it) => closedPages(it, 'bounded'), TABLE_KEY_ROWS.pages(ITEM, 'bounded')],
    ['empty', ['emptyBehavior', 'mergeEmptyCells'], closedEmpty, TABLE_KEY_ROWS.empty(ITEM)],
    ['style', ['visuallyHidden'], closedLook, TABLE_KEY_ROWS.style(ITEM)],
  ];
  const TABLE_ENGINES = [
    undefined,
    ['table.style'],
    ['table.style', 'table.keepTogether'],
    ['table.style', 'table.mergeEmptyCells'],
  ];

  it.each(SECTIONS)('(%s) says each value as its row does', (where, keys, closed, choice) => {
    const wrong: unknown[] = [];
    for (const key of keys) {
      const at = (value: unknown) =>
        readOf(where === 'style' ? { header: { [key]: value } } : { [key]: value });
      const rowsAt = (value: unknown, capabilities?: readonly string[]) =>
        keyRowList(i18n.t, at(value), capabilities, choice) as KeyRowList;
      const fieldOf = ({ fields }: KeyRowList) =>
        fields.find((one) => one.key === key) as KeyRowList['fields'][number];
      for (const value of [...valuesFor(fieldOf(rowsAt(true))), 'collapse', 'reserve']) {
        for (const capabilities of TABLE_ENGINES) {
          const read = at(value);
          const list = rowsAt(value, capabilities);
          const field = fieldOf(list);
          const mine = { ...list, fields: [field] };
          const row = drawnRow(mine);
          const own = offered(key, where, capabilities) ? WORDS : {};
          const said = expected(row, field, value, own);
          const table = { i18n, path: ITEM, capabilities };
          const summary = closed({ ...table, read });
          // Beside it, what the section says of the other keys, and nothing more.
          const others = closed({ ...table, read: readOf({}) })
            .split('・')
            .filter((words) => words !== UNSET_WORDS[key]);
          const all = [...others, ...said.split('・')].sort();
          if (summary.split('・').sort().join('・') !== all.join('・')) {
            wrong.push({ key, value, capabilities, summary, said });
          }
          const held = heldBy(mine, row);
          // A switch is said by what it does ("Header repeats"), not as on or off.
          if (typeof value !== 'boolean' && !summary.includes(held)) {
            wrong.push({ key, value, capabilities, summary, held });
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it.each([
    [undefined, '標準・'],
    [['table.style'], '標準・'],
    [[], ''],
  ])('says each fill as its row does on an engine with %j', (capabilities, beside) => {
    const table = { i18n, path: ITEM, capabilities };
    for (const value of [...VALUES, ...KIND_VALUES.color]) {
      const style = { backgroundColor: value };
      const list = fillRow(style, capabilities);
      const row = drawnRow(list);
      const said = expected(row, list.fields[0], value, {});
      const read = readOf({ type: 'table', style });
      expect(closedStyle({ ...table, read }, list, stripes(capabilities))).toBe(`${beside}${said}`);
    }
  });

  const HEIGHTS = [...VALUES, ...MEASURES];
  it.each(HEIGHTS.map((value) => [value]))(
    'says a least height of %j under fixed rows',
    (value) => {
      const read = readOf({ row: { height: 20, minHeight: value } });
      const row = drawnRow(minHeightRow(i18n.t, read, undefined, ITEM) as KeyRowList);
      expect(closedRows({ i18n, read, path: ITEM, capabilities: undefined })).toBe(
        `行の高さ 固定 20pt・見出し 自動・余白 4pt・${unshownAs(row) ?? `最小の高さ ${row.said}`}`,
      );
    },
  );
});

describe('the style of a part of a table', () => {
  // One section has all of its keys, so a value is said with its label where its words
  // alone would not tell which key it is of.
  const LABELLED = ['opacity', 'textCombineUpright'];

  type RowsPlace = readonly [
    place: string,
    node: (style: object) => object,
    rows: (node: object, capabilities?: readonly string[]) => StyleRows,
    closed: (table: ClosedTable, rows: StyleRows) => string,
  ];
  const props = (node: object, capabilities?: readonly string[]) => ({
    controller: { read: readOf(node) } as EditorController,
    path: ITEM,
    capabilities,
    fontFamilies: [],
  });
  const part =
    (name: 'header' | 'row') =>
    (node: object, capabilities?: readonly string[]): StyleRows =>
      styleRows(i18n.t, props(node, capabilities), { part: name });
  /** The rows of the first entry of `list`, one of the lists of the table `node`. */
  function entryRows(
    list: 'columns' | 'headerGroups',
    node: object,
    capabilities?: readonly string[],
  ): StyleRows {
    const path = `${ITEM}.${list}[0]`;
    const [entry] = (node as Readonly<Record<string, readonly object[]>>)[list];
    const read: ReadFn = (at) => (at === path ? entry : readOf(node)(at));
    const controller = { read } as EditorController;
    return styleRows(i18n.t, { ...props(node, capabilities), controller, path }, {});
  }
  const NO_FILL: KeyRowList = {
    fields: [],
    values: {},
    context: { shape: 'Style', unset: 'initial' },
  };
  const PLACES: readonly RowsPlace[] = [
    [
      'header',
      (style) => ({ header: { style } }),
      part('header'),
      (table, rows) => closedBand(table, 'header', rows),
    ],
    [
      'body',
      (style) => ({ row: { style } }),
      part('row'),
      (table, rows) => closedBand(table, 'row', rows),
    ],
    [
      'banded',
      (alternateStyle) => ({ row: { alternateStyle } }),
      (node, capabilities) => stripeRows(i18n.t, props(node, capabilities)),
      (table, rows) =>
        closedStyle(table, NO_FILL, rows)
          .replace(/^(標準|縞模様|カスタム)・/, '')
          .replace(/^縞模様（行）：/, ''),
    ],
    ...(
      [
        ['a column of text', 'columns', {}],
        ['a column of cells', 'columns', { cell: { items: [] } }],
        ['a column of QR codes', 'columns', { type: 'qr_code' }],
        ['a column of images', 'columns', { type: 'image' }],
        ['a header group', 'headerGroups', {}],
      ] as const
    ).map(
      ([place, list, entry]): RowsPlace => [
        place,
        (style) => ({ type: 'table', [list]: [{ ...entry, style }] }),
        (node, capabilities) => entryRows(list, node, capabilities),
        // These have no closed section, only a disclosure that counts. What the words of
        // one would be is made for any place, so it is held to the rows here too.
        (_table, rows) => closedSummary(i18n, [rows], wholeStyleParts(i18n, rows), ''),
      ],
    ),
  ];

  /** One value of one key, as its row is drawn, and what is said of it in words. */
  interface Tried {
    readonly key: string;
    readonly value: unknown;
    readonly capabilities: readonly string[] | undefined;
    readonly rows: StyleRows;
    readonly row: RowSays;
    readonly said: string;
    readonly held: string;
  }
  /** Every value of one key in one place on one engine, each with a row. */
  function tried(
    engine: string,
    { field, choices }: ReturnType<typeof keysOf>[number],
    rowsAt: (style: object, capabilities?: readonly string[]) => StyleRows,
  ): readonly Tried[] {
    const { key } = field;
    const capabilities = ENGINES[engine](field);
    return [...valuesFor(field), ...choices].flatMap((value) => {
      const rows = rowsAt({ [key]: value }, capabilities);
      const fields = rows.fields.filter((one) => one.key === key);
      // The colour of the bands has none: the swatch shows it.
      if (fields.length === 0) {
        return [];
      }
      const row = drawnRow({ ...rows, fields });
      const words = expected(row, field, value, STYLE_WORDS);
      const bare = LABELLED.includes(key) && row.unshown === undefined;
      const said = bare && !words.startsWith(row.label) ? `${row.label} ${words}` : words;
      const held = heldBy({ ...rows, fields }, row);
      return [{ key, value, capabilities, rows, row, said, held }];
    });
  }
  const KEYS = keysOf({ kind: 'style' });
  /** A case per key and engine: all keys in one take seconds. */
  const KEY_CASES = Object.keys(ENGINES).flatMap((engine) =>
    KEYS.map((one) => [engine, one.field.key, one] as const),
  );
  /** Fewer values than are tried of a key: of the colour of the bands those that are no
   * text, of any other all. */
  const most = (place: string, key: string) =>
    place === 'banded' && key === 'backgroundColor' ? 9 : VALUES.length - 1;

  describe.each(PLACES)('(%s)', (place, nodeOf, rowsOf, closedOf) => {
    it.each(KEY_CASES)('on an engine with %s says each %s as its row does', (engine, key, one) => {
      const all = tried(engine, one, (style, capabilities) => rowsOf(nodeOf(style), capabilities));
      const said = all.map(({ rows, row, ...each }) => {
        const read = readOf(nodeOf({ [key]: each.value }));
        const table = { i18n, read, path: ITEM, capabilities: each.capabilities };
        return { ...each, summary: closedOf(table, rows) };
      });
      const wrong = said.filter(
        (each) => each.summary !== each.said || !each.summary.includes(each.held),
      );
      expect(wrong).toEqual([]);
      expect(all.length).toBeGreaterThan(most(place, key));
    });

    describe.each(['every key', 'no key'])(
      'on an engine with %s with a value it cannot show',
      (engine) => {
        const capabilities = ENGINES[engine](KEYS[0].field);
        const partsOf: PartsOf = (style) => {
          const node = nodeOf(style);
          const rows = rowsOf(node, capabilities);
          const table = { i18n, read: readOf(node), path: ITEM, capabilities };
          // The colour of the bands has no row: the preset it makes is not of the rows.
          const look = ['標準', '縞模様', 'カスタム'];
          const parts = closedOf(table, rows).split('・');
          return {
            parts: parts.filter((one) => !look.includes(one)),
            rows: rows.fields.map(({ key }) => key),
          };
        };
        besideCases(KEYS, partsOf, 15);
      },
    );
  });

  // The list of rules has a chip for each value, in the words of the closed section; a
  // colour is a dot after its label.
  const CHIPS: ShortWords = {
    fontWeight: { '"normal"': '太字にしない' },
    fontStyle: { '"normal"': '斜体にしない' },
  };
  const RULE = `${ITEM}.row.conditionalStyles[0]`;
  const ruleRows = (style: object, capabilities?: readonly string[]) => {
    const read: ReadFn = (path) => (path === RULE ? { style } : undefined);
    const controller = { read } as EditorController;
    return styleRows(i18n.t, { ...props({}, capabilities), controller, path: RULE }, {});
  };
  /** The chips of a rule: what each says, after `●` where it has a dot. */
  function chipsOf(rows: StyleRows): readonly string[] {
    const holder = document.createElement('div');
    holder.innerHTML = renderToStaticMarkup(
      <Japanese>
        <StyleChips rows={rows} styleNameCount={0} />
      </Japanese>,
    );
    return Array.from(holder.querySelectorAll('.rounded-full'), (one) => {
      const dot = one.querySelector('[style]') === null ? '' : '●';
      return `${dot}${one.textContent}`;
    });
  }
  it.each(KEY_CASES)(
    '(rule) on an engine with %s has one chip for each %s, as its row says it',
    (engine, key, one) => {
      const all = tried(engine, one, ruleRows).map(({ rows, row, said, ...each }) => {
        const { value } = each;
        // `said` is what the closed sections above are held to, whether the row shows the
        // value or not. A row without effect shows a text that is no color too.
        const dot =
          ['color', 'backgroundColor'].includes(key) &&
          typeof value === 'string' &&
          /^#[0-9a-f]{6}$/i.test(value);
        const chip = CHIPS[key]?.[JSON.stringify(value)] ?? (dot ? `●${row.label}` : said);
        return { ...each, chip, chips: chipsOf(rows) };
      });
      expect(all.filter(({ chip, chips }) => chips.join('|') !== chip)).toEqual([]);
      expect(all.length).toBeGreaterThan(most('rule', key));
    },
  );

  describe.each(['every key', 'no key'])(
    '(rule) on an engine with %s with a value it cannot show',
    (engine) => {
      const capabilities = ENGINES[engine](KEYS[0].field);
      const partsOf: PartsOf = (style) => {
        const rows = ruleRows(style, capabilities);
        return { parts: chipsOf(rows), rows: rows.fields.map(({ key }) => key) };
      };
      besideCases(KEYS, partsOf, 15);
    },
  );
});

describe('the size limits', () => {
  it.each(['text', 'table'])('of a %s say each value as their rows do', (type) => {
    const wrong: unknown[] = [];
    for (const key of ['minWidth', 'maxWidth', 'minHeight', 'maxHeight']) {
      for (const value of [...VALUES, ...MEASURES]) {
        for (const capabilities of [undefined, []]) {
          const read = readOf({ type, box: { [key]: value } });
          const choice = sizeLimitRows(boxTarget(ITEM, type), type === 'table');
          const list = keyRowList(i18n.t, read, capabilities, choice) as KeyRowList;
          const field = list.fields.find((one) => one.key === key) as KeyRowList['fields'][number];
          const mine = { ...list, fields: [field] };
          const row = drawnRow(mine);
          const said = expected(row, field, value, {});
          const summary = closedSummary(i18n, [list], [], 'なし');
          const held = heldBy(mine, row);
          if (summary !== said || !summary.includes(held)) {
            wrong.push({ key, value, capabilities, summary, said, held });
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe('on the panel', () => {
  function Panel({ text, capabilities }: { text: string; capabilities?: readonly string[] }) {
    return (
      <Japanese>
        <PropertyPanel controller={useEditor(text)} path={ITEM} capabilities={capabilities} />
      </Japanese>
    );
  }

  /** What each section with rows of `tab` says closed, and what those of its rows say
   * that have a value (the ones with an ×). */
  function sections(tab: string, item: string, capabilities?: readonly string[]) {
    const { unmount } = render(<Panel text={flowDocument(item)} capabilities={capabilities} />);
    fireEvent.click(screen.getByRole('tab', { name: tab }));
    const press = (expanded: boolean) => {
      for (const toggle of document.querySelectorAll(`h3 > button[aria-expanded="${expanded}"]`)) {
        fireEvent.click(toggle);
      }
    };
    press(true);
    const ids = Array.from(document.querySelectorAll('[data-section]'));
    const closed = ids.map((section) => {
      const summary = section.querySelector('h3 > button')?.getAttribute('aria-describedby');
      return document.getElementById(summary ?? '')?.textContent ?? '';
    });
    press(false);
    const said = ids.map((section, index) => ({
      closed: closed[index],
      rows: Array.from(section.querySelectorAll('[data-field-row]'))
        .filter((row) => row.querySelector('button[aria-label$="の設定を消す"]') !== null)
        .map(rowSays),
    }));
    unmount();
    return said.filter(({ rows }) => rows.length > 0);
  }

  it.each([
    ['ellipse', undefined, 'textAlign: ""', ['文字配置（表示できない値）'], [UNSHOWN]],
    [
      'ellipse',
      undefined,
      'borderWidth: { top: 1 }, letterSpacing: " "',
      ['文字の間隔（表示できない値）', '枠線の太さ（辺ごと）'],
      [UNSHOWN, SIDES],
    ],
    [
      'container',
      undefined,
      'verticalAlign: middle, borderRadius: 4',
      ['中央', '角丸 4pt'],
      ['中央', '4pt'],
    ],
    [
      'container',
      [],
      'borderStyle: dashed, opacity: 9',
      ['枠線の種類 破線', '不透明度 9'],
      ['破線', '9'],
    ],
    [
      'text',
      undefined,
      'fontSize: 9, overflow: true, writingMode: vertical_rl',
      ['9pt', '縦書き', '中身のはみ出し設定 オン'],
      ['9pt', '縦書き', 'オン'],
    ],
    ['line', undefined, 'width: 2, opacity: 0.5', ['2pt', '50%'], ['2pt', '50%']],
    ['text', [], 'opacity: 0.5', ['50%'], ['50%']],
    ['text', undefined, 'opacity: 0.3333', ['33.3%'], ['33.3%']],
    ['text', [], 'opacity: 0.3333', ['33.3%'], ['33.3%']],
    ['image', undefined, 'textDecoration: underline', ['下線'], ['下線']],
    ['ellipse', undefined, 'textDecoration: line_through', ['取り消し線'], ['取り消し線']],
    ['container', undefined, 'textDecoration: none', ['下線・取り消し線 なし'], ['なし']],
    [
      'char_grid',
      undefined,
      'textAlign: right, borderStyle: dashed',
      ['右寄せ', '枠線の種類 破線'],
      ['右寄せ', '破線'],
    ],
  ] as const)('of a %s on an engine with %j and %s', (type, capabilities, style, closed, rows) => {
    const said = sections('装飾', `{ type: ${type}, style: { ${style} } }`, capabilities);
    expect(said.map((section) => section.closed)).toEqual(closed);
    expect(said.map((section) => section.rows.map((row) => row.unshown ?? row.said))).toEqual(
      rows.map((row) => [row]),
    );
  });

  // The label of this switch is the very word the section has for its "on".
  it.each([
    [
      '内容',
      'keepTogether: "yes"',
      '行を次のページに続ける・見出し行をくり返す・途中で分けない（表示できない値）',
    ],
    ['装飾', 'header: { visuallyHidden: "yes" }', '標準・見出し行を隠す（表示できない値）'],
  ])('of a table (%s) does not say that a switch with %s is on', (tab, written, closed) => {
    const table = `{ type: table, data: { key: rows }, columns: [ { label: A } ], ${written} }`;
    const said = sections(tab, table).filter(({ rows }) => rows.some(({ unshown }) => unshown));
    expect(said).toEqual([{ closed, rows: [expect.objectContaining({ unshown: UNSHOWN })] }]);
  });
});
