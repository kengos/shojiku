// The frames an item's bindings resolve in: its own `data:`, the rows an array
// source opens, and its `bindings:` entries.
import { describe, expect, it } from 'vitest';
import { dataFrame, declarationFrame, rowFrame } from './bindingRefs';

const LINES = { key: 'a.lines' };
const ESCAPED = { key: 'lines', scope: 'document' };

describe('the frames of a binding', () => {
  it('a list joins the rows around it, unless it says `scope: document`', () => {
    expect(dataFrame('list', LINES, ['orders'])).toEqual(['orders']);
    expect(rowFrame('list', LINES, ['orders'])).toEqual(['orders', 'a', 'lines']);
    expect(dataFrame('list', ESCAPED, ['orders'])).toEqual([]);
    expect(rowFrame('list', ESCAPED, ['orders'])).toEqual(['lines']);
  });

  it.each(['table', 'repeat', 'repeat_flow'])('a %s reads from the root', (type) => {
    expect(dataFrame(type, LINES, ['orders'])).toEqual([]);
    expect(rowFrame(type, LINES, ['orders'])).toEqual(['a', 'lines']);
  });

  it('an item that is no source opens no rows, nor does a source with no key', () => {
    expect(dataFrame('text', LINES, ['orders'])).toEqual(['orders']);
    expect(dataFrame('text', ESCAPED, ['orders'])).toEqual([]);
    expect(rowFrame('text', LINES, ['orders'])).toBeNull();
    expect(rowFrame('list', {}, ['orders'])).toBeNull();
  });

  it('only a list resolves its declarations in its own rows', () => {
    expect(declarationFrame('list', LINES, ['orders'])).toEqual(['orders', 'a', 'lines']);
    expect(declarationFrame('list', {}, ['orders'])).toEqual(['orders']);
    expect(declarationFrame('repeat', LINES, ['orders'])).toEqual(['orders']);
    expect(declarationFrame('text', LINES, ['orders'])).toEqual(['orders']);
  });
});
