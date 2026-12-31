// Tests for styleSurfaces.ts: what each item type is offered beyond the engine's
// key catalog, and the two routes that read it. Which controls each type shows
// is `controlsByType.test.tsx`'s.

import { describe, expect, it } from 'vitest';
import { WIRE_ITEM_TYPES } from '../testkit/itemTypes';
import { known } from '../testkit/styleKeyNames';
import {
  charGridTextKeys,
  opacityDecorationOnly,
  opacityOffered,
  overflowKeyOf,
  paddingOffered,
  sectionHelpKey,
  textHelpKey,
} from './styleSurfaces';

describe('styleSurfaces', () => {
  it('routes each type to the overflow key it takes, or none', () => {
    expect(overflowKeyOf('text')).toBe('textOverflow');
    expect(overflowKeyOf('page_number')).toBe('textOverflow');
    expect(overflowKeyOf('container')).toBe('overflow');
    for (const ignores of ['list', 'image', 'rect', 'char_grid', 'table']) {
      expect(overflowKeyOf(ignores)).toBeNull();
    }
  });

  it('offers opacity on every type with a `Style` that paints but a table, whose grid is always opaque', () => {
    expect(WIRE_ITEM_TYPES.filter((type) => opacityOffered(type, undefined))).toEqual([
      'text',
      'rect',
      'page_number',
      'image',
      'container',
      'qr_code',
      'list',
      'char_grid',
      'ellipse',
      'checkbox',
    ]);
  });

  it('offers opacity only on an engine that declares it, for an image on its own key too', () => {
    expect(opacityOffered('rect', ['style.opacity'])).toBe(true);
    expect(opacityOffered('rect', [])).toBe(false);
    expect(opacityOffered('image', ['style.opacity'])).toBe(false);
    expect(opacityOffered('image', ['style.opacity', 'image.opacity'])).toBe(true);
  });

  it('says opacity fades only the fill and border of a QR code and a container', () => {
    expect(WIRE_ITEM_TYPES.filter(opacityDecorationOnly)).toEqual(['container', 'qr_code']);
  });

  it('gives a char_grid its glyph keys, and its alignment where the engine declares it', () => {
    expect(known(charGridTextKeys(undefined))).toEqual([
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
    ]);
    expect(charGridTextKeys([])).not.toContain('textAlign');
    expect(charGridTextKeys([])).toContain('fontSize');
    expect(charGridTextKeys(['char_grid.textAlign'])).toContain('textAlign');
  });

  it('never offers padding where the engine has nothing to inset', () => {
    for (const ignores of ['rect', 'ellipse', 'checkbox']) {
      expect(paddingOffered(ignores, undefined)).toBe(false);
    }
  });

  it('explains the text section only where it does something unexpected', () => {
    expect(textHelpKey('container')).toBe('panel.itemSection.text.inheritHelp');
    expect(textHelpKey('char_grid')).toBe('panel.itemSection.text.charGridHelp');
    expect(textHelpKey('text')).toBeUndefined();
  });

  it('explains the overflow of a type by the key it takes, and a list’s text', () => {
    expect(sectionHelpKey('overflow', 'text')).toBe('panel.itemSection.overflow.textOverflowHelp');
    expect(sectionHelpKey('overflow', 'container')).toBe('panel.itemSection.overflow.overflowHelp');
    expect(sectionHelpKey('overflow', 'list')).toBeUndefined();
    expect(sectionHelpKey('text', 'list')).toBe('panel.itemSection.text.listHelp');
    expect(sectionHelpKey('typesetting', 'text')).toBeUndefined();
  });

  it('explains the opacity of every type, and the border color of a check mark', () => {
    expect(sectionHelpKey('opacity', 'line')).toBe('panel.itemSection.opacity.help');
    expect(sectionHelpKey('fill', 'checkbox')).toBe('panel.itemSection.fill.checkboxHelp');
    expect(sectionHelpKey('fill', 'ellipse')).toBeUndefined();
    expect(sectionHelpKey('text', 'checkbox')).toBeUndefined();
  });
});
