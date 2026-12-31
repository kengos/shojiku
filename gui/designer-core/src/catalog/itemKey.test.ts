import { describe, expect, it } from 'vitest';
import { itemTypes } from './defs';
import { itemKeyFacts } from './itemKey';

describe('itemKeyFacts', () => {
  it('says whether an item type needs a key it takes', () => {
    expect(itemKeyFacts('rect', 'box')).toEqual({ required: true, needs: [] });
    expect(itemKeyFacts('text', 'box')).toEqual({ required: false, needs: [] });
    // A branch's `type` is required on every item.
    expect(itemKeyFacts('page_break', 'type')).toEqual({ required: true, needs: [] });
  });

  it('names the capability an engine must have to take the key there', () => {
    expect(itemKeyFacts('table', 'box')).toEqual({ required: false, needs: ['table.box'] });
  });

  it('is undefined for a key the type does not take', () => {
    expect(itemKeyFacts('line', 'box')).toBeUndefined();
    expect(itemKeyFacts('line', 'styleNames')).toBeUndefined();
    expect(itemKeyFacts('text', 'constructor')).toBeUndefined();
  });

  it('knows which item types take a link', () => {
    const linked = itemTypes().filter((type) => itemKeyFacts(type, 'link') !== undefined);
    expect([...linked].sort()).toEqual(['image', 'text']);
  });

  it('is undefined for a type the catalog does not know', () => {
    expect(itemKeyFacts('nope', 'box')).toBeUndefined();
    expect(itemKeyFacts('constructor', 'box')).toBeUndefined();
  });
});
