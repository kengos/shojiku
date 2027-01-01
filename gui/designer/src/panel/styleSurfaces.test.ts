// Tests for styleSurfaces.ts: what each item type is offered beyond the engine's
// key catalog, and the two routes that read it. Which controls each type shows
// is `controlsByType.test.tsx`'s.

import { describe, expect, it } from 'vitest';
import { WIRE_ITEM_TYPES } from '../testkit/itemTypes';
import {
  opacityDecorationOnly,
  overflowKeyOf,
  paddingOffered,
  sectionHelpKey,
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

  it('says opacity fades only the fill and border of a QR code and a container', () => {
    expect(WIRE_ITEM_TYPES.filter(opacityDecorationOnly)).toEqual(['container', 'qr_code']);
  });

  it('never offers padding where the engine has nothing to inset', () => {
    for (const ignores of ['rect', 'ellipse', 'checkbox']) {
      expect(paddingOffered(ignores, undefined)).toBe(false);
    }
  });

  it('explains the text section only where it does something unexpected', () => {
    expect(sectionHelpKey('text', 'container')).toBe('panel.itemSection.text.inheritHelp');
    expect(sectionHelpKey('text', 'char_grid')).toBe('panel.itemSection.text.charGridHelp');
    expect(sectionHelpKey('text', 'table')).toBe('panel.tableSection.text.help');
    expect(sectionHelpKey('text', 'text')).toBeUndefined();
  });

  it('explains the overflow of a type by the key it takes, and a list’s text', () => {
    expect(sectionHelpKey('overflow', 'text')).toBe('panel.itemSection.overflow.textOverflowHelp');
    expect(sectionHelpKey('overflow', 'container')).toBe('panel.itemSection.overflow.overflowHelp');
    expect(sectionHelpKey('overflow', 'list')).toBeUndefined();
    expect(sectionHelpKey('text', 'list')).toBe('panel.itemSection.text.listHelp');
  });

  it('says what vertical writing on a container and a table reaches', () => {
    expect(sectionHelpKey('typesetting', 'container')).toBe(
      'panel.itemSection.typesetting.inheritHelp',
    );
    expect(sectionHelpKey('typesetting', 'table')).toBe('panel.itemSection.typesetting.tableHelp');
    expect(sectionHelpKey('typesetting', 'text')).toBeUndefined();
  });

  it('explains the opacity of every type, and the fill of two others', () => {
    expect(sectionHelpKey('opacity', 'line')).toBe('panel.itemSection.opacity.help');
    expect(sectionHelpKey('fill', 'checkbox')).toBe('panel.itemSection.fill.checkboxHelp');
    expect(sectionHelpKey('fill', 'char_grid')).toBe('panel.itemSection.fill.charGridHelp');
    expect(sectionHelpKey('fill', 'ellipse')).toBeUndefined();
    expect(sectionHelpKey('text', 'checkbox')).toBeUndefined();
  });
});
