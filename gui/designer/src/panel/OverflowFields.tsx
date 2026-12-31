// What a box that holds other items (a container, and the two sub-template frames
// through `FrameForm`) does with what does not fit: hide what sticks out, or not.
// The key is not inherited, so only a named style can give an item a value other
// than the one the engine starts at.

import { enumValues } from '@shojiku/designer-core';
import type { EditorController } from '../editor/useEditor';
import type { DefaultsSection } from '../hooks/useDocViews';
import type { CascadeContext } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { engineDefault } from './engineDefaults';
import { hasCapability } from './itemPanelProps';
import { applyPanelOp, plainTextOp } from './model';
import { StyleSelect } from './StyleSelect';

export interface OverflowFieldProps {
  /** The item's type; left out for a repeat's cell or card, which has none. */
  readonly type?: string;
  readonly path: string;
  readonly controller: EditorController;
  readonly ctx: CascadeContext;
  readonly onNavigate?: (section: DefaultsSection) => void;
}

/** Whether the engine declares the key at all — the field is withheld
 * otherwise. */
export function overflowOffered(capabilities: readonly string[] | undefined): boolean {
  return hasCapability(capabilities, 'style.overflow');
}

export function OverflowField({ type, path, controller, ctx, onNavigate }: OverflowFieldProps) {
  return (
    <StyleSelect
      styleKey="overflow"
      effective={effectiveValueIn(ctx, 'overflow')}
      initial={engineDefault('overflow', type)}
      options={enumValues('Overflow')}
      onCommit={(v) => applyPanelOp(controller, plainTextOp(path, ['style', 'overflow'], v))}
      onSource={onNavigate}
    />
  );
}
