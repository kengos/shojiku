// Tests for hooks/useDiagnosticFix.ts: the batch reaches the document of today.
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { EditorController } from '../editor/useEditor';
import { useDiagnosticFix } from './useDiagnosticFix';

it('applies the batch through the newest editor, after a document swap too', () => {
  const ops = [{ op: 'removeKey', keys: ['a'] }] as const;
  const before = vi.fn<EditorController['applyAll']>(() => ({ ok: true }));
  const after = vi.fn<EditorController['applyAll']>(() => ({ ok: true }));
  const hook = renderHook(({ applyAll }) => useDiagnosticFix(applyAll), {
    initialProps: { applyAll: before },
  });
  hook.result.current(ops);
  expect(before.mock.calls).toEqual([[ops]]);
  hook.rerender({ applyAll: after });
  hook.result.current(ops);
  expect(before).toHaveBeenCalledTimes(1);
  expect(after.mock.calls).toEqual([[ops]]);
});
