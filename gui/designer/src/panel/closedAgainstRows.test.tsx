// What a closed section says, held against the rows it opens onto: a value with a row
// is never left out, and is named by the row's own label and words, or by a word this
// file lists. Every key, value and engine is tried on what the panel draws from: the
// sections (`styleTab`, `tableClosedSections`, `closedSummary`) and one real row each.
// The last block tries a few of them on the panel itself, so that both are what is on
// the screen. The words are Japanese: a spelling of the file is then seen by its letters.
//
// The style of a frame has no closed section, only a disclosure that counts its keys.

import {
  type CatalogField,
  type ReadFn,
  type StyleSurface,
  surfaceFields,
  surfaceKeys,
} from '@shojiku/designer-core';
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { type EditorController, useEditor } from '../editor/useEditor';
import { I18nProvider, useI18n } from '../i18n/context';
import { addCatalogKey, restoreCatalog } from '../testkit/catalogRelease';
import { flowDocument, ITEM } from '../testkit/entryTable/entry';
import { WIRE_ITEM_TYPES } from '../testkit/itemTypes';
import { sizeLimitRows } from './boxKeyRows';
import { boxTarget } from './boxTarget';
import { closedSummary } from './closedSummary';
import { PropertyPanel } from './PropertyPanel';
import { COMPOSITES } from './schema/composites';
import { type KeyRowChoice, type KeyRowList, keyRowList } from './schema/keyRowList';
import { SchemaFields } from './schema/SchemaFields';
import { styleTab } from './styleTab';
import {
  type ClosedTable,
  closedEmpty,
  closedPages,
  closedRows,
  closedStyle,
} from './tableClosedSections';
import { minHeightRow, TABLE_KEY_ROWS } from './tableKeyRows';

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
  const input = row.querySelector('input');
  if (input === null) {
    const group = row.querySelector('[role="group"]') as Element;
    const text = group.textContent as string;
    // A colour is named too; the file has the code.
    const said = /#[0-9a-f]{6}/.exec(text)?.[0] ?? text;
    return { label, unshown, said, list: false, inWords: group.querySelector('button') === null };
  }
  if (input.type === 'checkbox') {
    return { label, unshown, said: input.checked ? 'オン' : 'オフ', list: false };
  }
  const unit = /^-?\d+(\.\d+)?$/.test(input.value) ? input.nextElementSibling?.textContent : '';
  return { label, unshown, said: `${input.value}${unit ?? ''}`, list: false };
}

/** The words a section has of its own for a value, by key and value as JSON. */
type ShortWords = Readonly<Record<string, Readonly<Record<string, string>>>>;

const LENGTHS = { '0.5': '0.5pt', '9': '9pt', '"4mm"': '4mm', '"50%"': '50%' };
const POINTS = { '0': '0pt', '0.5': '0.5pt', '9': '9pt' };
const RED = '"#ff0000"';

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
  },
  color: { [RED]: '文字 #ff0000' },
  backgroundColor: { [RED]: '背景 #ff0000' },
  opacity: { '0': '0%', '0.5': '50%' },
  textDecoration: {
    '"none"': '下線・取り消し線 なし',
    '"underline"': '下線',
    '"line_through"': '取り消し線',
    '"underline line_through"': '下線・取り消し線',
    '"line_through underline"': '下線・取り消し線',
  },
  textCombineUpright: { '"none"': 'しない', '"all"': '全体を1字分に', '{"digits":2}': '2桁まで' },
};
const MARK_WORDS: ShortWords = {
  ...STYLE_WORDS,
  borderWidth: POINTS,
  borderColor: { [RED]: '#ff0000' },
};
const LINE_WORDS: ShortWords = {
  width: POINTS,
  color: { [RED]: '#ff0000' },
  opacity: STYLE_WORDS.opacity,
};

/** Values no key was made for, and one of each kind. */
const VALUES: readonly unknown[] = [
  ...['', ' ', 'abc', 'wavy', 'a\nb', '4mm', '50%', '#ff0000'],
  ...[true, false, 0, 0.5, 9, -5, 1e21],
  ...[{ top: 1 }, { digits: 2 }, [1]],
];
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

/** What the closed section has to say of the one value a row has. */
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
    row.unshown ?? (agrees ? short : undefined) ?? (choice ? row.said : `${row.label} ${row.said}`)
  );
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

const readOf =
  (node: unknown): ReadFn =>
  (path) =>
    path === ITEM ? node : undefined;

/** The engines a value of `field` is tried on. */
function engines(
  field: CatalogField,
  all: readonly string[],
): readonly (readonly string[] | undefined)[] {
  return [undefined, [], ['style.border'], all.filter((key) => !field.needs.includes(key))];
}
const EVERY = Array.from(
  new Set(surfaceFields({ kind: 'style' }, new Set()).flatMap(({ needs }) => needs)),
);

describe('a section of the decoration tab', () => {
  const surface = (type: string): StyleSurface =>
    type === 'line' ? { kind: 'lineStyle' } : { kind: 'style' };
  const ofItem = (type: string): StyleSurface =>
    type === 'line' ? surface(type) : { kind: 'itemStyle', type };
  const tab = (type: string, style: object, capabilities?: readonly string[]) =>
    styleTab(i18n, {
      controller: { read: readOf({ type, style }) } as EditorController,
      path: ITEM,
      view: { type },
      capabilities,
      fontFamilies: [],
    });
  const wordsOf = (type: string) =>
    type === 'line'
      ? LINE_WORDS
      : ['ellipse', 'checkbox'].includes(type)
        ? MARK_WORDS
        : STYLE_WORDS;

  const TYPES = WIRE_ITEM_TYPES.filter(
    (type) => type !== 'table' && surfaceKeys(ofItem(type)).length > 0,
  );

  it.each(TYPES)('of a %s says each value as its row does', (type) => {
    const wrong: unknown[] = [];
    let tried = 0;
    for (const { field, choices } of keysOf(surface(type))) {
      for (const value of [...VALUES, ...choices]) {
        for (const capabilities of engines(field, EVERY)) {
          const { rows, sections } = tab(type, { [field.key]: value }, capabilities);
          for (const { fields, summary } of sections) {
            const mine = fields.filter(({ key }) => key === field.key);
            // Not asked of `setRows`: the summary is made from what that answers.
            if (mine.length === 0) {
              continue;
            }
            tried += 1;
            const row = drawnRow({ ...rows, fields: mine });
            const said = expected(row, field, value, wordsOf(type));
            if (summary !== said) {
              wrong.push({ key: field.key, value, capabilities, summary, said });
            }
            // A choice of the panel, or on and off, is never as the file spells it.
            const spelt = typeof value === 'boolean' || choices.includes(value as string);
            if (summary !== summary.trim() || (spelt && /[a-z]/.test(summary))) {
              wrong.push({ key: field.key, value, capabilities, summary });
            }
          }
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(tried).toBeGreaterThan(surfaceKeys(surface(type)).length);
  });

  it.each(TYPES)('of a %s with nothing set says so', (type) => {
    const said = tab(type, {}).sections.map(({ summary }) => summary);
    expect(new Set(said)).toEqual(new Set([UNSET]));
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
    cellPadding: { '0': '余白 0pt', '0.5': '余白 0.5pt', '9': '余白 9pt', '1e+21': '余白 1e+21' },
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
    ['style', ['visuallyHidden'], closedStyle, TABLE_KEY_ROWS.style(ITEM)],
  ];
  const ENGINES = [undefined, [], ['table.keepTogether'], ['table.mergeEmptyCells']];

  it.each(SECTIONS)('(%s) says each value as its row does', (where, keys, closed, choice) => {
    const wrong: unknown[] = [];
    for (const key of keys) {
      for (const value of [...VALUES, 'collapse', 'reserve']) {
        for (const capabilities of ENGINES) {
          const read = readOf(where === 'style' ? { header: { [key]: value } } : { [key]: value });
          const list = keyRowList(i18n.t, read, capabilities, choice) as KeyRowList;
          const field = list.fields.find((one) => one.key === key) as CatalogField;
          const row = drawnRow({ ...list, fields: list.fields.filter((one) => one === field) });
          const own = offered(key, where, capabilities) ? WORDS : {};
          const said = expected(row, field, value, own);
          const table = { i18n, path: ITEM, capabilities };
          const summary = closed({ ...table, read });
          // Beside it, what the section says of the other keys, and nothing more.
          const others = closed({ ...table, read: readOf({}) })
            .split('・')
            .filter((words) => words !== UNSET_WORDS[key]);
          const all = row.unshown === undefined ? [...others, said].sort() : [said];
          if (summary.split('・').sort().join('・') !== all.join('・')) {
            wrong.push({ key, value, capabilities, summary, said });
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it.each(VALUES.map((value) => [value]))('says a least height of %j under fixed rows', (value) => {
    const read = readOf({ row: { height: 20, minHeight: value } });
    const row = drawnRow(minHeightRow(i18n.t, read, undefined, ITEM) as KeyRowList);
    expect(closedRows({ i18n, read, path: ITEM, capabilities: undefined })).toBe(
      row.unshown ?? `行の高さ 固定 20pt・見出し 自動・余白 4pt・最小の高さ ${row.said}`,
    );
  });
});

describe('the size limits', () => {
  it.each(['text', 'table'])('of a %s say each value as their rows do', (type) => {
    const wrong: unknown[] = [];
    for (const key of ['minWidth', 'maxWidth', 'minHeight', 'maxHeight']) {
      for (const value of VALUES) {
        for (const capabilities of [undefined, []]) {
          const read = readOf({ type, box: { [key]: value } });
          const choice = sizeLimitRows(boxTarget(ITEM, type), type === 'table');
          const list = keyRowList(i18n.t, read, capabilities, choice) as KeyRowList;
          const field = list.fields.find((one) => one.key === key) as CatalogField;
          const row = drawnRow({ ...list, fields: list.fields.filter((one) => one === field) });
          const said = expected(row, field, value, {});
          const summary = closedSummary(i18n, [list], [], 'なし');
          if (summary !== said) {
            wrong.push({ key, value, capabilities, summary, said });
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
    ['ellipse', undefined, 'textAlign: ""', [UNSHOWN], [UNSHOWN]],
    [
      'ellipse',
      undefined,
      'borderWidth: { top: 1 }, letterSpacing: " "',
      [UNSHOWN, SIDES],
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
});
