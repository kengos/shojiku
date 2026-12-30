// The panel asks the engine's key catalog which capabilities a style key or a
// value needs, and where a key does nothing or less, and holds no list of its
// own. Each case makes the catalog answer
// something else, as an engine release would, and expects the panel to follow.
// What the panel offers with the catalog as it is, is `engineSupport.test.ts`'s.

import type { Below, StyleKeyCondition, StyleSurface } from '@shojiku/designer-core';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { cascadeAt } from '../testkit/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { borderStyleChoices } from './borderStyleChoices';
import { conversionCauses } from './conversionCauses';
import { PropertyPanel } from './PropertyPanel';
import { combineOffered, plainRun, spansAuthorable } from './spanConversion';
import {
  charGridTextKeys,
  opacityDecorationOnly,
  opacityOffered,
  paddingOffered,
} from './styleSurfaces';
import {
  keyActs,
  type TypesettingKey,
  typesettingKeys,
  typesettingOptions,
} from './typesettingModel';
import {
  baselineOffered,
  combinedDecorationOffered,
  fitChoices,
  textOverflowChoices,
} from './valueChoices';

/** What an engine release changes, by place: `LineBreak.strict` for a value,
 * `image.opacity` for a style key on an item type, `text+spans.writingMode` on a
 * text with spans and `span.textCombineUpright` on a span; `decoration`
 * and `padding` go by the item type alone. Empty = the catalog as it is. */
const release = vi.hoisted(() => ({
  value: {} as Record<string, string[]>,
  surface: {} as Record<string, string[]>,
  styleKey: {} as Record<string, string[]>,
  condition: {} as Record<string, StyleKeyCondition | undefined>,
  inert: {} as Record<string, string[]>,
  decoration: {} as Record<string, string[]>,
  below: {} as Record<string, readonly Below[]>,
  padding: {} as Record<string, boolean>,
}));

vi.mock('@shojiku/designer-core', async (original) => {
  const core = await original<typeof import('@shojiku/designer-core')>();
  const place = (surface: StyleSurface, key: string) =>
    surface.kind !== 'itemStyle'
      ? `span.${key}`
      : `${surface.type}${surface.spans === true ? '+spans' : ''}.${key}`;
  const typeOf = (surface: StyleSurface) => (surface.kind === 'itemStyle' ? surface.type : 'span');
  return {
    ...core,
    valueNeeds: (choice: string, value: string) =>
      release.value[`${choice}.${value}`] ?? core.valueNeeds(choice, value),
    surfaceNeeds: (surface: StyleSurface, key: string) =>
      release.surface[place(surface, key)] ?? core.surfaceNeeds(surface, key),
    styleKeyNeeds: (surface: StyleSurface, key: string) =>
      release.styleKey[place(surface, key)] ?? core.styleKeyNeeds(surface, key),
    styleKeyCondition: (surface: StyleSurface, key: string) =>
      place(surface, key) in release.condition
        ? release.condition[place(surface, key)]
        : core.styleKeyCondition(surface, key),
    inertValues: (surface: StyleSurface, key: string) =>
      release.inert[place(surface, key)] ?? core.inertValues(surface, key),
    decorationOnly: (surface: StyleSurface) =>
      release.decoration[typeOf(surface)] ?? core.decorationOnly(surface),
    styleKeyBelow: (surface: StyleSurface, key: string) =>
      release.below[place(surface, key)] ?? core.styleKeyBelow(surface, key),
    ignoresPadding: (surface: StyleSurface) =>
      release.padding[typeOf(surface)] ?? core.ignoresPadding(surface),
  };
});

afterEach(() => {
  release.value = {};
  release.surface = {};
  release.styleKey = {};
  release.condition = {};
  release.inert = {};
  release.decoration = {};
  release.below = {};
  release.padding = {};
});

/** The panel over a document of one horizontal text. */
function TextPanel() {
  const editor = useEditor(
    'sections:\n  body:\n    type: flow\n    items:\n      - { type: text, text: a }\n',
  );
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path="sections.body.items[0]" />
    </I18nProvider>
  );
}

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

describe('a style key that acts in another writing mode', () => {
  const subject = (hasSpans: boolean, vertical: boolean) => ({ type: 'text', hasSpans, vertical });

  it('acts in both directions once the engine states no condition', () => {
    expect(keyActs(subject(false, false), 'textOrientation')).toBe(false);
    release.condition = { 'text.textOrientation': undefined };
    expect(keyActs(subject(false, false), 'textOrientation')).toBe(true);
    expect(keyActs(subject(false, true), 'textOrientation')).toBe(true);
  });

  it('acts only in the direction the condition names', () => {
    release.condition = { 'text.lineBreak': { writingMode: 'horizontal_tb' } };
    expect(keyActs(subject(false, false), 'lineBreak')).toBe(true);
    expect(keyActs(subject(false, true), 'lineBreak')).toBe(false);
  });

  it('shows on a horizontal text without a value of its own once it acts there', () => {
    release.condition = { 'text.textOrientation': undefined };
    render(<TextPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
    fireEvent.click(screen.getByRole('button', { name: 'Vertical text & line breaks' }));
    expect(screen.queryByRole('combobox', { name: 'Character orientation' })).not.toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Horizontal in vertical' })).toBeNull();
  });

  it('leaves the list where only the spans put a condition on it', () => {
    release.condition = {
      'text+spans.hangingPunctuation': undefined,
      'text+spans.lineBreak': { writingMode: 'vertical_rl' },
      'text.textSpacingTrim': { writingMode: 'vertical_rl' },
      'text+spans.textSpacingTrim': { writingMode: 'vertical_rl' },
    };
    expect(typesettingKeys(subject(true, false), undefined)).toEqual([
      'writingMode',
      'textOrientation',
      'textCombineUpright',
      'textSpacingTrim',
      'hangingPunctuation',
    ]);
    expect(typesettingKeys(subject(true, true), undefined)).toContain('lineBreak');
    expect(typesettingKeys(subject(false, false), undefined)).toContain('lineBreak');
  });
});

describe('a style key that does less on one item type', () => {
  it('withholds the values the item draws like the initial one', () => {
    release.inert = { 'char_grid.textCombineUpright': ['digits4'], 'text.lineBreak': ['loose'] };
    expect(typesettingOptions('textCombineUpright', undefined, 'char_grid')).toEqual([
      'none',
      'digits2',
      'digits3',
      'all',
    ]);
    expect(typesettingOptions('lineBreak', undefined, 'text')).toEqual([
      'normal',
      'strict',
      'anywhere',
    ]);
    expect(typesettingOptions('lineBreak', undefined, 'table')).toContain('loose');
  });

  it('drops an inherited value from a char_grid’s hint where it does nothing', () => {
    release.inert = { 'char_grid.textCombineUpright': ['digits4'] };
    const from = (value: object | string) => {
      const nodes: Record<string, unknown> = {
        'body.items[0]': { type: 'container', style: { textCombineUpright: value } },
        'body.items[0].items[0]': { type: 'char_grid' },
      };
      const ctx = cascadeAt((path) => nodes[path], 'body.items[0].items[0]');
      return effectiveValueIn(ctx, 'textCombineUpright').origin;
    };
    expect(from({ digits: 4 })).toBe('unset');
    expect(from('all')).toBe('inherited');
  });

  it('looks for a char_grid’s value where the engine does', () => {
    const outer = [{ part: 'own', layers: ['outer', 'defaults'] }];
    release.below = { 'char_grid.fontWeight': [], 'char_grid.fontSize': outer };
    const nodes: Record<string, unknown> = {
      'body.items[0]': { type: 'container', style: { fontWeight: 'bold', fontSize: 12 } },
      'body.items[0].items[0]': { type: 'char_grid' },
    };
    const ctx = cascadeAt((path) => nodes[path], 'body.items[0].items[0]');
    expect(effectiveValueIn(ctx, 'fontWeight').value).toBe('');
    expect(effectiveValueIn(ctx, 'fontSize').value).toBe('12');
  });

  it('says where opacity fades only the fill and border', () => {
    release.decoration = { rect: ['opacity'], container: ['color'] };
    expect(opacityDecorationOnly('rect')).toBe(true);
    expect(opacityDecorationOnly('container')).toBe(false);
    expect(opacityDecorationOnly('qr_code')).toBe(true);
  });

  it('offers padding where the engine moves something by it', () => {
    release.padding = { rect: false, text: true, line: false };
    expect(paddingOffered('rect', undefined)).toBe(true);
    expect(paddingOffered('text', undefined)).toBe(false);
    // A line has no `box` to write one in.
    expect(paddingOffered('line', undefined)).toBe(false);
    expect(paddingOffered('rect', [])).toBe(false);
  });
});

describe('what changes when a plain text gets spans', () => {
  const causes = (style: Record<string, string>) =>
    conversionCauses(
      (path) =>
        path === 'sections.body.items[0]' ? { type: 'text', text: 'a', style } : undefined,
      'sections.body.items[0]',
    );
  const vertical = { writingMode: 'vertical_rl' };

  it('names an overflow value where a text with spans draws it like the initial one', () => {
    release.inert = { 'text+spans.textOverflow': ['ellipsis', 'clip'] };
    expect(causes({ textOverflow: 'shrink' })).toEqual([]);
    expect(causes({ textOverflow: 'ellipsis' })).toEqual(['ellipsis']);
    // Only the two values that have a sentence of their own are named.
    expect(causes({ textOverflow: 'clip' })).toEqual([]);
  });

  it('names hanging punctuation in the direction where spans stop it', () => {
    release.condition = { 'text+spans.hangingPunctuation': { writingMode: 'horizontal_tb' } };
    expect(causes({ hangingPunctuation: 'allow_end' })).toEqual([]);
    expect(causes({ hangingPunctuation: 'allow_end', ...vertical })).toEqual(['hanging']);
    release.condition = { 'text+spans.hangingPunctuation': undefined };
    expect(causes({ hangingPunctuation: 'allow_end' })).toEqual([]);
  });
});
