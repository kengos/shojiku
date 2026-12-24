import { describe, expect, it } from 'vitest';
import { itemPosition, itemsOf, itemsOwner, ownerPathOf } from './itemsPath';

describe('itemsOf', () => {
  it('appends .items to a section path', () => {
    expect(itemsOf('sections.body')).toBe('sections.body.items');
  });

  it('appends .items to a nested item path', () => {
    expect(itemsOf('sections.body.items[0].items[2]')).toBe(
      'sections.body.items[0].items[2].items',
    );
  });
});

describe('itemsOwner', () => {
  it('returns the section for a section item list', () => {
    expect(itemsOwner('sections.body.items')).toBe('sections.body');
  });

  it('returns the container item for a nested item list', () => {
    expect(itemsOwner('sections.body.items[0].items')).toBe('sections.body.items[0]');
  });

  it('returns null for a table column list', () => {
    expect(itemsOwner('sections.body.items[0].columns')).toBeNull();
  });

  it('returns null for a top-level key named items', () => {
    expect(itemsOwner('items')).toBeNull();
  });
});

describe('itemPosition', () => {
  it('returns the owner, the item list and the index of a nested item', () => {
    expect(itemPosition('sections.body.items[0].items[2]')).toEqual({
      owner: 'sections.body.items[0]',
      parent: 'sections.body.items[0].items',
      index: 2,
    });
  });

  it('returns null for a section path', () => {
    expect(itemPosition('sections.body')).toBeNull();
  });

  it('returns null for a table column path', () => {
    expect(itemPosition('sections.body.items[0].columns[1]')).toBeNull();
  });
});

describe('ownerPathOf', () => {
  it('returns the container item that holds a nested item', () => {
    expect(ownerPathOf('sections.body.items[0].items[2]')).toBe('sections.body.items[0]');
  });

  it('returns the section that holds a top-level item', () => {
    expect(ownerPathOf('sections.body.items[3]')).toBe('sections.body');
  });

  it('returns null for a section path', () => {
    expect(ownerPathOf('sections.body')).toBeNull();
  });

  it('returns null for a table column path', () => {
    expect(ownerPathOf('sections.body.items[0].columns[1]')).toBeNull();
  });
});
