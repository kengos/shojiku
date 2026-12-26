// The words the catalog section shows, against the catalog it lists from: every
// key and every choice written out here has its word, and the group table puts
// each of the keys a style disclosure lists in one group; a list declaration's
// fields and reading scopes are worded too. A key the engine adds fails nothing:
// it shows as itself until it is worded, and the gallery page lists it
// (`unworded.ts`). Every new string is in all six catalogs.

import { surfaceFields, surfaceKeys } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG as CATALOG } from '../../i18n/catalog';
import { translate } from '../../i18n/render';
import { known, STYLE_KEY_NAMES } from '../../testkit/styleKeyNames';
import { entryFields } from '../bindingsModel';
import { INHERITED_STYLE_FIELDS } from '../defaultsModel';
import { STYLE_FIELDS } from '../styleFieldSpecs';
import { styleOptionLabel } from '../styleLabels';
import { COMPOSITES } from './composites';
import { blocksOf, FIELD_GROUPS } from './fieldGroups';
import { hasWordIn } from './unworded';
import { editedField } from './widgets';

const en = CATALOG.en.chrome;
const t = (key: string, args?: Record<string, string | number>) =>
  translate(CATALOG, ['en'], key, 'en', args);

/** The keys of a list item that a section draws, or a row beside it. */
const LIST_KEYS = ['bindings', 'overflowText', 'text'];

/** The choices a style surface offers. */
const CHOICES: Readonly<Record<string, readonly string[]>> = {
  borderStyle: ['solid', 'double', 'dashed', 'dotted'],
  fontStyle: ['normal', 'italic'],
  fontWeight: ['normal', 'bold'],
  hangingPunctuation: ['none', 'allow_end', 'force_end'],
  lineBreak: ['normal', 'strict', 'loose', 'anywhere'],
  overflow: ['visible', 'hidden'],
  textAlign: ['left', 'center', 'right'],
  textOrientation: ['mixed', 'upright'],
  textOverflow: ['visible', 'shrink', 'ellipsis', 'clip'],
  textSpacingTrim: ['space_all', 'normal', 'trim_start'],
  verticalAlign: ['top', 'middle', 'bottom'],
  writingMode: ['horizontal_tb', 'vertical_rl'],
};

describe('labels', () => {
  it('has an English label for every key a surface is known to list', () => {
    expect(surfaceKeys({ kind: 'style' })).toEqual(expect.arrayContaining([...STYLE_KEY_NAMES]));
    expect(surfaceKeys({ kind: 'item', type: 'list' })).toEqual(expect.arrayContaining(LIST_KEYS));
    expect(
      [...STYLE_KEY_NAMES, ...LIST_KEYS].filter((key) => !Object.hasOwn(en, `panel.field.${key}`)),
    ).toEqual([]);
  });

  it.each(Object.entries(CHOICES))('words every known choice of %s', (key, values) => {
    const field = surfaceFields({ kind: 'style' }, COMPOSITES).find((one) => one.key === key);
    expect(field && editedField(field).spec).toMatchObject({
      kind: 'enum',
      values: expect.arrayContaining([...values]),
    });
    const has = hasWordIn(en);
    expect(values.filter((value) => !has(key, value))).toEqual([]);
  });

  it('carries every string the section added in all six languages', () => {
    const added = Object.keys(en).filter(
      (key) =>
        key.startsWith('panel.schema.') ||
        key.startsWith('panel.source.') ||
        ['borderWidth', 'borderStyle', 'borderColor', 'borderRadius', 'textDecoration']
          .concat(['overflowText', 'bindings'])
          .some((field) => key === `panel.field.${field}`),
    );
    expect(added).toHaveLength(20);
    for (const [language, catalog] of Object.entries(CATALOG)) {
      expect([language, added.filter((key) => !Object.hasOwn(catalog.chrome, key))]).toEqual([
        language,
        [],
      ]);
    }
    expect(Object.keys(CATALOG)).toHaveLength(6);
  });
});

describe('the list declaration cards', () => {
  const entry = surfaceFields({ kind: 'item', type: 'list' }, COMPOSITES).flatMap((field) =>
    field.key === 'bindings' ? entryFields(field) : [],
  );

  it('label every field of a declaration, and word every reading scope', () => {
    const keys = ['format', 'key', 'placeholder', 'scope'];
    expect(entry.map((field) => field.key)).toEqual(expect.arrayContaining(keys));
    expect(keys.filter((key) => !Object.hasOwn(en, `panel.field.${key}`))).toEqual([]);
    const scope = entry.find((field) => field.key === 'scope')?.spec;
    expect(scope).toMatchObject({
      kind: 'enum',
      choice: 'BindingScope',
      values: expect.arrayContaining(['element', 'document']),
    });
    expect(['element', 'document'].map((value) => styleOptionLabel(t, 'scope', value))).toEqual([
      'Each row',
      'Document',
    ]);
  });

  it('carry every string they added in all six languages', () => {
    const added = Object.keys(en).filter(
      (key) =>
        key.startsWith('panel.bindings.') ||
        key.startsWith('panel.binding.') ||
        ['panel.field.key', 'panel.field.scope', 'panel.overflowText.note'].includes(key),
    );
    expect(added).toHaveLength(24);
    for (const [language, catalog] of Object.entries(CATALOG)) {
      expect([language, added.filter((key) => !Object.hasOwn(catalog.chrome, key))]).toEqual([
        language,
        [],
      ]);
    }
  });

  it('name the button that clears a setting after its field in all six languages', () => {
    const names = Object.entries(CATALOG).map(([language, catalog]) => [
      language,
      catalog.chrome['panel.schema.clear'],
    ]);
    expect(Object.fromEntries(names)).toEqual({
      en: 'Clear {field}',
      ja: '「{field}」の設定を消す',
      'zh-cn': '清除“{field}”的设置',
      'zh-tw': '清除「{field}」的設定',
      hi: '“{field}” की सेटिंग हटाएँ',
      fil: 'Alisin ang setting na “{field}”',
    });
  });

  it('show the literal braces their copy names', () => {
    expect(t('panel.bindings.intro')).toBe('Decides what goes into each {name} in the entry text.');
    expect(t('panel.overflowText.note')).toContain('back to “+{count}”');
  });
});

describe('the words of an unset field', () => {
  it('put the value first in the unset row of a select in all six languages', () => {
    const rows = Object.entries(CATALOG).map(([language, catalog]) => [
      language,
      catalog.chrome['defaults.unsetWith'],
    ]);
    expect(Object.fromEntries(rows)).toEqual({
      en: '{value} (not set)',
      ja: '{value}（未設定）',
      'zh-cn': '{value}（未设置）',
      'zh-tw': '{value}（未設定）',
      hi: '{value} (सेट नहीं)',
      fil: '{value} (hindi nakatakda)',
    });
  });

  it('say where the value of an unset field comes from in all six languages', () => {
    const lines = Object.entries(CATALOG).map(([language, { chrome }]) => [
      language,
      [
        chrome['panel.schema.unsetValue'],
        chrome['panel.source.unread'],
        chrome['panel.source.open'],
      ],
    ]);
    expect(Object.fromEntries(lines)).toEqual({
      en: ['Value when not set: {value}', '{source} ({value})', '{source}, {place}'],
      ja: ['未設定のときの値 {value}', '{source}（{value}）', '{source}、{place}'],
      'zh-cn': ['未设置时的值：{value}', '{source}（{value}）', '{source}，{place}'],
      'zh-tw': ['未設定時的值：{value}', '{source}（{value}）', '{source}，{place}'],
      hi: ['सेट न होने पर मान: {value}', '{source} ({value})', '{source}, {place}'],
      fil: ['Halaga kapag hindi nakatakda: {value}', '{source} ({value})', '{source}, {place}'],
    });
  });
});

describe('the group table', () => {
  const grouped = FIELD_GROUPS.flatMap((group) => group.keys);
  const ownedByNamedStyle = new Set(STYLE_FIELDS.map((spec) => spec.key));
  const ownedByDefaults = new Set(INHERITED_STYLE_FIELDS.map((spec) => spec.key));

  it('places each known key a style disclosure lists in exactly one group', () => {
    const namedStyle = STYLE_KEY_NAMES.filter((key) => !ownedByNamedStyle.has(key));
    expect(namedStyle).toHaveLength(16);
    expect([...grouped].sort()).toEqual([...namedStyle].sort());
    expect(new Set(grouped).size).toBe(grouped.length);
    const defaults = known(surfaceKeys({ kind: 'defaultsStyle' })).filter(
      (key) => !ownedByDefaults.has(key),
    );
    expect(defaults).toHaveLength(7);
    expect(defaults.filter((key) => !grouped.includes(key))).toEqual([]);
  });

  it('heads every group but the last', () => {
    const titles = FIELD_GROUPS.flatMap((group) => group.titleKey ?? []);
    expect(titles).toHaveLength(FIELD_GROUPS.length - 1);
    expect(FIELD_GROUPS.at(-1)?.titleKey).toBeUndefined();
    expect(titles.map((key) => t(key))).toEqual([
      'Spacing & lines',
      'Border',
      'Vertical position & overflow',
      'Vertical writing & line breaking',
    ]);
  });
});

describe('blocksOf', () => {
  const key = (item: string) => item;

  it('puts ungrouped keys first, groups in table order, and drops an empty group', () => {
    const blocks = blocksOf(['opacity', 'overflowText', 'lineBreak', 'letterSpacing'], key);
    expect(blocks).toEqual([
      { titleKey: undefined, ruled: false, items: ['overflowText'] },
      { titleKey: 'panel.schema.group.spacing', ruled: false, items: ['letterSpacing'] },
      { titleKey: 'panel.schema.group.vertical', ruled: false, items: ['lineBreak'] },
      { titleKey: undefined, ruled: true, items: ['opacity'] },
    ]);
  });

  it('orders a group by the table, and rules the headless group only after another', () => {
    expect(blocksOf(['textDecoration', 'letterSpacing'], key)[0].items).toEqual([
      'letterSpacing',
      'textDecoration',
    ]);
    expect(blocksOf(['opacity'], key)).toEqual([
      { titleKey: undefined, ruled: false, items: ['opacity'] },
    ]);
  });
});
