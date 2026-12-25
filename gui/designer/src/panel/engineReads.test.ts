// The panel asks the engine's key catalog which capabilities a style key or a
// value needs, and holds no list of its own. Each case makes the catalog answer
// something else, as an engine release would, and expects the panel to follow.
// What the panel offers with the catalog as it is, is `engineSupport.test.ts`'s.

import type { StyleSurface } from '@shojiku/designer-core';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { borderStyleChoices } from './borderStyleChoices';
import { combineOffered, plainRun, spansAuthorable } from './spanConversion';
import { charGridTextKeys, opacityOffered } from './styleSurfaces';
import { type TypesettingKey, typesettingKeys, typesettingOptions } from './typesettingModel';
import {
  baselineOffered,
  combinedDecorationOffered,
  fitChoices,
  textOverflowChoices,
} from './valueChoices';

/** What an engine release changes, by place: `LineBreak.strict` for a value,
 * `image.opacity` for a style key on an item type, `text+spans.writingMode` on a
 * text with spans and `span.textCombineUpright` on a span. Empty = the catalog
 * as it is. */
const release = vi.hoisted(() => ({
  value: {} as Record<string, string[]>,
  surface: {} as Record<string, string[]>,
  styleKey: {} as Record<string, string[]>,
}));

vi.mock('@shojiku/designer-core', async (original) => {
  const core = await original<typeof import('@shojiku/designer-core')>();
  const place = (surface: StyleSurface, key: string) =>
    surface.kind === 'span'
      ? `span.${key}`
      : `${surface.type}${surface.spans === true ? '+spans' : ''}.${key}`;
  return {
    ...core,
    valueNeeds: (choice: string, value: string) =>
      release.value[`${choice}.${value}`] ?? core.valueNeeds(choice, value),
    surfaceNeeds: (surface: StyleSurface, key: string) =>
      release.surface[place(surface, key)] ?? core.surfaceNeeds(surface, key),
    styleKeyNeeds: (surface: StyleSurface, key: string) =>
      release.styleKey[place(surface, key)] ?? core.styleKeyNeeds(surface, key),
  };
});

afterEach(() => {
  release.value = {};
  release.surface = {};
  release.styleKey = {};
});

describe('a value that needs another capability', () => {
  it.each([
    ['TextOverflow.shrink', textOverflowChoices, ['visible']],
    ['ImageFit.stretch', fitChoices, ['contain']],
    ['BorderStyleKind.double', borderStyleChoices, ['solid']],
    [
      'LineBreak.anywhere',
      (caps: string[]) => typesettingOptions('lineBreak', caps, 'text'),
      ['normal'],
    ],
    [
      'TextCombineUpright.none',
      (caps: string[]) => typesettingOptions('textCombineUpright', caps),
      ['digits2', 'digits3', 'digits4'],
    ],
  ])('withholds %s without it, and offers it with it', (place, ask, others) => {
    const [, value] = place.split('.');
    release.value = { [place]: ['later'] };
    const without = ask([]);
    expect(without).not.toContain(value);
    expect(without).toEqual(expect.arrayContaining(others));
    expect(ask(['later'])).toContain(value);
  });

  it('offers a value that no longer needs one', () => {
    release.value = {
      'TextOverflow.clip': [],
      'TextDecoration.underline line_through': [],
      'AlignItems.baseline': [],
    };
    expect(textOverflowChoices([])).toEqual(['visible', 'shrink', 'ellipsis', 'clip']);
    expect(combinedDecorationOffered([])).toBe(true);
    expect(baselineOffered([])).toBe(true);
  });
});

describe('a style key that needs other capabilities on one item type', () => {
  it('withholds an opacity field until the engine declares all of them', () => {
    release.styleKey = { 'rect.opacity': ['first', 'second'] };
    expect(opacityOffered('rect', undefined)).toBe(true);
    expect(opacityOffered('rect', ['first', 'second'])).toBe(true);
    expect(opacityOffered('rect', ['first'])).toBe(false);
    expect(opacityOffered('rect', ['second'])).toBe(false);
    expect(opacityOffered('text', ['style.opacity'])).toBe(true);
  });

  it('withholds a typesetting key, of a text with spans apart from one without', () => {
    release.styleKey = { 'text+spans.lineBreak': ['later'], 'list.writingMode': [] };
    const offered = (type: string, hasSpans: boolean, key: TypesettingKey, caps: string[]) =>
      typesettingKeys({ type, hasSpans, vertical: true }, caps).includes(key);
    expect(offered('text', true, 'lineBreak', ['style.lineBreak'])).toBe(false);
    expect(offered('text', true, 'lineBreak', ['later'])).toBe(true);
    expect(offered('text', false, 'lineBreak', ['style.lineBreak'])).toBe(true);
    expect(offered('list', false, 'writingMode', [])).toBe(true);
  });

  it('withholds a char_grid row by what the item type needs, not by the key’s own', () => {
    release.surface = { 'char_grid.color': ['later'], 'char_grid.textAlign': [] };
    expect(charGridTextKeys([])).toContain('textAlign');
    expect(charGridTextKeys([])).not.toContain('color');
    expect(charGridTextKeys(['later'])).toContain('color');
  });

  it('withholds spans in a vertical text, and the toggle on one span', () => {
    release.surface = { 'text+spans.writingMode': ['later'], 'span.textCombineUpright': ['tcy'] };
    expect(spansAuthorable(['text.spans'], true)).toBe(false);
    expect(spansAuthorable(['text.spans', 'later'], true)).toBe(true);
    expect(spansAuthorable(['text.spans'], false)).toBe(true);
    const runs = [plainRun('12')];
    expect(combineOffered(['later'], true, runs)).toBe(false);
    expect(combineOffered(['tcy'], true, runs)).toBe(true);
  });
});
