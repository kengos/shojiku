import { enumValues } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG } from './catalog';
import { choiceLabel, wordingAt } from './choiceLabel';
import type { MessageArgs } from './format';
import { translate } from './render';

/** `t` bound to one language alone, so a missing translation is not covered by
 * the English one. */
const only = (language: string) => (key: string) =>
  translate({ [language]: DEFAULT_CATALOG[language] }, [language], key, language);

/** Where each control's words are, and the engine choice it offers. Only the
 * controls that word a value through `choiceLabel` with one fixed prefix are
 * here. `JustifySelect` and the controls that use `styleOptionLabel` have their
 * words tested in `panel/engineChoices.test.tsx`, `panel/styleLabels.test.ts`
 * and `panel/schema/catalogLabels.test.ts`. */
const WORDED: readonly (readonly [string, string])[] = [
  ['toolbar.align', 'TextAlign'],
  ['data.otherTools.align', 'TextAlign'],
  ['border.style', 'BorderStyleKind'],
  ['panel.fit', 'ImageFit'],
  ['panel.band.repeat', 'Repeat'],
  ['panel.charGrid.mode', 'WritingMode'],
  ['panel.charGrid.kinsoku', 'KinsokuMode'],
  ['panel.repeat.direction', 'GridDirection'],
  ['panel.repeat.breakBefore', 'BreakBefore'],
  ['panel.layout.fill', 'GridDirection'],
  ['panel.qr.ec', 'EcLevel'],
  ['panel.tableSettings.empty', 'EmptyBehavior'],
  ['format.label', 'NamedFormatKind'],
];

describe('choiceLabel', () => {
  it('is the wording at the prefix', () => {
    expect(choiceLabel(only('en'), 'toolbar.align', 'left')).toBe('Align left');
    expect(choiceLabel(only('ja'), 'panel.layout.fill', 'column')).toBe('縦→横の順');
  });

  it('is the value itself when nothing words it, never the message key', () => {
    expect(choiceLabel(only('en'), 'toolbar.align', 'justify')).toBe('justify');
  });
});

describe('wordingAt', () => {
  it('is the words at the key with their arguments, and nothing where there are none', () => {
    const t = (key: string, args?: MessageArgs) =>
      translate(DEFAULT_CATALOG, ['en'], key, 'en', args);
    expect(wordingAt(t, 'panel.repeat.hint', { max: 9 })).toContain('(9 at most)');
    expect(wordingAt(t, 'panel.column.kindHint.barcode')).toBeUndefined();
  });
});

describe('the words for the values the engine takes', () => {
  it.each(WORDED)('%s words every value of %s in every language', (prefix, name) => {
    const values = enumValues(name);
    expect(values.length).toBeGreaterThan(1);
    const missing = Object.entries(DEFAULT_CATALOG).flatMap(([language, { chrome }]) =>
      values
        .filter((value) => !Object.hasOwn(chrome, `${prefix}.${value}`))
        .map((value) => [language, value]),
    );
    expect(missing).toEqual([]);
  });

  it('are in six languages', () => {
    expect(Object.keys(DEFAULT_CATALOG)).toHaveLength(6);
  });
});
