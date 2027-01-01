// Which object of the document the rows show the keys of: one at a path, one the
// document itself holds, which no path names, or the document itself.

import { Editor } from '@shojiku/designer-core';
import { describe, expect, it, vi } from 'vitest';
import { keyRowList } from './keyRowList';
import type { KeyTarget } from './keyTarget';

const PAGE: KeyTarget = { surface: { kind: 'shape', shape: 'PageSpec' }, base: ['page'] };
const BAND = { surface: { kind: 'shape', shape: 'Band' }, path: 'sections.header' } as const;

/** The keys the rows for `target` in the document `text` find set. */
function values(text: string, target: KeyTarget) {
  const editor = Editor.create(text);
  return keyRowList(
    (key) => key,
    (path) => editor.read(path),
    undefined,
    { target },
  )?.values;
}

describe('the rows of an object the document itself holds', () => {
  it('shows its keys, and none while it is not written yet', () => {
    expect(values('page: { orientation: landscape }\n', PAGE)).toEqual({
      orientation: 'landscape',
    });
    expect(values('sections: {}\n', PAGE)).toEqual({});
    expect(values('page: ~\n', PAGE)).toEqual({});
  });

  it('has no rows where it is no map', () => {
    expect(values('page: A4\n', PAGE)).toBeUndefined();
  });
});

describe('the rows of the document itself', () => {
  const TEMPLATE: KeyTarget = { surface: { kind: 'shape', shape: 'Template' }, base: [] };

  it('shows the keys at its root', () => {
    expect(values('name: invoice\nversion: 2\n', TEMPLATE)).toMatchObject({
      name: 'invoice',
      version: 2,
    });
  });

  it('reads no key that has an editor of its own, such as all the content', () => {
    const read = vi.fn(() => undefined);
    keyRowList((key) => key, read, undefined, { target: TEMPLATE });
    expect(read.mock.calls.flat()).toEqual(['name', 'version']);
  });
});

describe('the rows of an object at a path', () => {
  it('has no rows until the node of the path is there', () => {
    expect(values('sections: { header: { height: 4 } }\n', { ...BAND, base: [] })).toEqual({
      height: 4,
    });
    expect(values('sections: { header: ~ }\n', { ...BAND, base: [] })).toBeUndefined();
    expect(values('sections: {}\n', { ...BAND, base: ['more'] })).toBeUndefined();
  });
});
