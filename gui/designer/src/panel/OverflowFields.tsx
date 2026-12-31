// What a frame that holds other items does with what does not fit: hide what
// sticks out, or not. The key is not inherited, so only a named style can give a
// frame a value other than the one the engine starts at.

import { enumValues } from '@shojiku/designer-core';
import type { EditorController } from '../editor/useEditor';
import type { CascadeContext } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { engineDefault } from './engineDefaults';
import { hasCapability } from './itemPanelProps';
import { applyPanelOp, plainTextOp } from './model';
import { StyleSelect } from './StyleSelect';

export interface OverflowFieldProps {
  readonly path: string;
  readonly controller: EditorController;
  readonly ctx: CascadeContext;
}

/** Whether the engine declares the key at all — the field is withheld
 * otherwise. */
export function overflowOffered(capabilities: readonly string[] | undefined): boolean {
  return hasCapability(capabilities, 'style.overflow');
}

export function OverflowField({ path, controller, ctx }: OverflowFieldProps) {
  return (
    <StyleSelect
      styleKey="overflow"
      effective={effectiveValueIn(ctx, 'overflow')}
      initial={engineDefault('overflow')}
      options={enumValues('Overflow')}
      onCommit={(v) => applyPanelOp(controller, plainTextOp(path, ['style', 'overflow'], v))}
      onSource={undefined}
    />
  );
}
