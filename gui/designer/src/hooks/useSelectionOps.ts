// Selection-scoped document operations: delete / duplicate a sequence item,
// wrap it in a container, and the right-click context menu that offers the same
// actions as accelerators. The window keyboard shortcuts that reach the same
// ops live in `useSelectionShortcuts`.

import { useCallback, useState } from 'react';
import type { EditorController } from '../editor/useEditor';
import { duplicateOps } from '../ids/copyIds';
import { wrapInContainerOps } from '../insert/wrap';
import { groupPathInfo } from '../panel/groupModel';
import { removeHeaderGroupOp } from '../panel/tableSettingsOps';
import { seqPosition } from '../tree/reorder';
import { nextSelectionAfterRemove, seqLength } from '../tree/selection';
import { type CopyNotice, useCopyNotice } from './useCopyNotice';
import { useSelectionShortcuts } from './useSelectionShortcuts';

export interface SelectionOpsOptions {
  readonly editor: EditorController;
  readonly deselectClearing: () => void;
  /** Escape closes an open fullscreen view first (its own dismissal), before
   * falling through to canvas deselect. */
  readonly docViewOpenRef: { readonly current: boolean };
  readonly dataViewOpenRef: { readonly current: boolean };
  readonly closeDocView: () => void;
  readonly closeDataView: () => void;
}

export interface SelectionOps {
  /** Remove the item at `path` (the context menu's row; the keyboard and the
   * Edit menu reach it through `deleteSelected`). */
  readonly deleteAt: (path: string) => void;
  readonly duplicateAt: (path: string) => void;
  readonly deleteSelected: () => void;
  readonly duplicateSelected: () => void;
  readonly wrapSelected: (path: string) => void;
  /** The right-click context menu (canvas box / tree row): its position + the
   * path it targets. */
  readonly contextMenu: { readonly x: number; readonly y: number; readonly path: string } | null;
  readonly openContextMenu: (path: string, x: number, y: number) => void;
  readonly closeContextMenu: () => void;
  /** Why the last duplicate (or saved-block insert, which reports through
   * `refuseCopy`) did not happen — `hooks/useCopyNotice`. */
  readonly copyNotice: string | null;
  readonly refuseCopy: CopyNotice['refuseCopy'];
}

export function useSelectionOps({
  editor,
  deselectClearing,
  docViewOpenRef,
  dataViewOpenRef,
  closeDocView,
  closeDataView,
}: SelectionOpsOptions): SelectionOps {
  // Destructured ONCE: the controller object is rebuilt every render, so the
  // memo/effect deps below must be these stable fields, never `editor` itself.
  const { selection, read, apply, applyAll, select, clearSelection, undo, redo, subscribe } =
    editor;
  const { copyNotice, refuseCopy } = useCopyNotice(subscribe);
  const [contextMenu, setContextMenu] = useState<{
    readonly x: number;
    readonly y: number;
    readonly path: string;
  } | null>(null);
  const openContextMenu = useCallback((path: string, x: number, y: number) => {
    setContextMenu({ x, y, path });
  }, []);
  const closeContextMenu = useCallback(() => setContextMenu(null), []);
  const wrapSelected = useCallback(
    (path: string) => {
      const ops = wrapInContainerOps(read, path);
      // The new container occupies the wrapped item's old path (insert-then-
      // remove leaves it at the same index), so re-selecting `path` lands on it.
      if (ops !== null && applyAll(ops).ok) {
        select(path);
      }
    },
    [read, applyAll, select],
  );

  // Delete removes a sequence item; ⌘/Ctrl+D duplicates it. Both act only on a
  // sequence-addressed path (`…items[n]`) — a section root is a no-op, and an
  // op-layer rejection changes nothing. After a delete the selection travels to
  // the surviving neighbour (or the enclosing node when the sequence empties) so
  // the panel does not snap back to page setup — the user keeps their place.
  // Both are PATH-scoped, with the selection-scoped pair below as the wrappers
  // the keyboard and the Edit menu use: the right-click menu acts on the path it
  // was opened at, never on whatever the selection happens to be by then.
  const deleteAt = useCallback(
    (path: string) => {
      const pos = seqPosition(path);
      if (pos === null) {
        return;
      }
      // Read the sequence length BEFORE the removal (a read that throws on an
      // alias-bomb subtree gives 0, which selects the enclosing node).
      const lengthBefore = seqLength(read, pos.parent);
      // A table's header group leaves through the panel's own door, so the
      // last one takes its `headerGroups` key with it whichever command the
      // reader used — the panel's button and this key must not write two
      // different files.
      const group = groupPathInfo(path);
      const op =
        group === null
          ? { op: 'removeItem' as const, path: pos.parent, index: pos.index }
          : removeHeaderGroupOp(group.tablePath, group.index, lengthBefore);
      if (!apply(op).ok) {
        return;
      }
      const next = nextSelectionAfterRemove(pos.parent, pos.index, lengthBefore);
      if (next === null) {
        clearSelection();
      } else {
        select(next);
      }
    },
    [read, apply, select, clearSelection],
  );
  const duplicateAt = useCallback(
    (path: string) => {
      const pos = seqPosition(path);
      // The copy takes fresh ids in the same batch (`ids/copyIds`), so a
      // duplicate never leaves two nodes answering to one anchor; a copy that
      // cannot be renamed whole is refused, and the topbar says why.
      if (pos === null) {
        return;
      }
      const batch = duplicateOps(read, pos.parent, pos.index);
      if (!batch.ok) {
        refuseCopy(batch.reason);
      } else if (applyAll(batch.ops).ok) {
        select(`${pos.parent}[${pos.index + 1}]`);
      }
    },
    [read, applyAll, select, refuseCopy],
  );
  const deleteSelected = useCallback(() => {
    if (selection !== null) {
      deleteAt(selection);
    }
  }, [selection, deleteAt]);
  const duplicateSelected = useCallback(() => {
    if (selection !== null) {
      duplicateAt(selection);
    }
  }, [selection, duplicateAt]);

  useSelectionShortcuts({
    undo,
    redo,
    deleteSelected,
    duplicateSelected,
    deselectClearing,
    docViewOpenRef,
    dataViewOpenRef,
    closeDocView,
    closeDataView,
  });

  return {
    deleteAt,
    duplicateAt,
    deleteSelected,
    duplicateSelected,
    wrapSelected,
    contextMenu,
    openContextMenu,
    closeContextMenu,
    copyNotice,
    refuseCopy,
  };
}
