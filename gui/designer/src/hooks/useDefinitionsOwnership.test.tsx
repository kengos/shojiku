// What `editDefinition` answers: an edit lands as one undo step, or changes
// nothing and says why. (Its cap and its place in a rename or a delete are
// `useDefsRestructure.test.tsx`'s.)

import { Editor, type Op } from '@shojiku/designer-core';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { DefsEdits, DefsEffect } from '../data/defsStep';
import { useEditor } from '../editor/useEditor';
import { useDefinitionsOwnership } from './useDefinitionsOwnership';

function mount(definitions: string | undefined) {
  return renderHook(() => {
    const editor = useEditor<DefsEdits, DefsEffect>('sections: {}\n', 1_048_576, []);
    const defs = useDefinitionsOwnership({
      definitions,
      stub: undefined,
      editor,
      onDefinitionsChange: undefined,
    });
    return { editor, defs };
  });
}

const title = (name: string, value: string): Op => ({
  op: 'setScalar',
  keys: ['properties', name, 'title'],
  value,
});
const noTitle = (name: string): Op => ({ op: 'removeKey', keys: ['properties', name, 'title'] });

const SHARED_MAP = '$defs: &p { total: { type: number } }\ntype: object\nproperties: *p\n';
const SHARED_ITEM =
  'type: object\nproperties:\n  total: { title: &t Total, type: number }\n  sum: { title: *t }\n  same: &s { type: number }\n  copy: *s\n';

describe('editDefinition', () => {
  it.each<[string, string, Op]>([
    ['the label of an item in an aliased map', SHARED_MAP, title('total', 'x')],
    [
      'the type of an item that is an alias',
      SHARED_ITEM,
      { op: 'setScalar', keys: ['properties', 'copy', 'type'], value: 'string' },
    ],
    ['clearing a label another item uses', SHARED_ITEM, noTitle('total')],
    [
      'an item added to an aliased map',
      SHARED_MAP,
      { op: 'putValue', keys: ['properties', 'new'], value: { type: 'string' } },
    ],
  ])('names a YAML alias as the reason and records no step: %s', (_what, definitions, op) => {
    const { result } = mount(definitions);
    act(() => {
      expect(result.current.defs.editDefinition(op)).toBe('aliased');
    });
    expect(result.current.defs.edits).toEqual([]);
    expect(result.current.defs.effectiveDefinitions).toBe(definitions);
    expect(result.current.editor.canUndo).toBe(false);
  });

  it('reads the edits made before it, in the same tick too', () => {
    const { result } = mount(SHARED_ITEM);
    act(() => {
      expect(result.current.defs.editDefinition(noTitle('sum'))).toBeNull();
      expect(result.current.defs.editDefinition(noTitle('total'))).toBeNull();
    });
    expect(result.current.defs.edits).toEqual([noTitle('sum'), noTitle('total')]);
    expect(result.current.defs.effectiveDefinitions).not.toContain('title');
  });

  it('does not apply the edit list again to check one more edit', () => {
    const { result } = mount(SHARED_ITEM);
    act(() => {
      result.current.defs.editDefinition(title('sum', 'Sum'));
    });
    const apply = vi.spyOn(Editor.prototype, 'apply');
    act(() => {
      result.current.defs.editDefinition(title('total', 'Total'));
      // The list is applied when the hook renders, not here.
      expect(apply).not.toHaveBeenCalled();
    });
    expect(apply).toHaveBeenCalled();
    apply.mockRestore();
  });

  it('keeps an edit that only misses: a cleared label the document never had', () => {
    const { result } = mount(SHARED_ITEM);
    act(() => {
      expect(result.current.defs.editDefinition(title('same', 'Same'))).toBeNull();
      expect(result.current.defs.editDefinition(noTitle('same'))).toBeNull();
      // Now there is no label to clear.
      expect(result.current.defs.editDefinition(noTitle('same'))).toBeNull();
    });
    expect(result.current.defs.edits).toEqual([noTitle('same')]);
    expect(result.current.defs.effectiveDefinitions).toBe(SHARED_ITEM);
  });

  it('starts from empty definitions when there are none', () => {
    const { result } = mount(undefined);
    act(() => {
      expect(result.current.defs.editDefinition(title('a', 'A'))).toBeNull();
    });
    expect(result.current.defs.effectiveDefinitions).toContain('title: A');
  });
});
