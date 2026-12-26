// A diagnostics quick-fix: the fix model already built the op batch; one
// transactional `applyAll` lands it as a single undo step. Diagnostics re-derive
// on the next render, so the fixed row drops on its own — no manual refresh.

import type { Op } from '@shojiku/designer-core';
import { useCallback } from 'react';
import type { EditorController } from '../editor/useEditor';

export function useDiagnosticFix(
  applyAll: EditorController['applyAll'],
): (ops: readonly Op[]) => void {
  return useCallback((ops: readonly Op[]) => void applyAll(ops), [applyAll]);
}
