// What a box does with content that does not fit: `textOverflow` for the text
// surfaces that honour it (the text shrinks, ends in "…", is cut, or runs past
// the box), `overflow` for a box that holds other items (a container, and the
// two sub-template frames through `FrameForm`) — hide what sticks out, or not.
// Both keys are not inherited, so only a named style can give an item a value
// other than the one the engine starts at.

import { enumValues } from '@shojiku/designer-core';
import type { EditorController } from '../editor/useEditor';
import type { DefaultsSection } from '../hooks/useDocViews';
import type { CascadeContext } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { engineDefault } from './engineDefaults';
import { hasCapability } from './itemPanelProps';
import { applyPanelOp, plainTextOp } from './model';
import { StyleSelect } from './StyleSelect';
import { textOverflowChoices } from './valueChoices';

export interface OverflowFieldProps {
  /** `textOverflow` for a text surface, `overflow` for a box of items. */
  readonly styleKey: 'textOverflow' | 'overflow';
  /** The item's type; left out for a repeat's cell or card, which has none. */
  readonly type?: string;
  readonly path: string;
  readonly controller: EditorController;
  readonly ctx: CascadeContext;
  readonly capabilities?: readonly string[];
  readonly onNavigate?: (section: DefaultsSection) => void;
}

/** Whether the engine declares the key at all — the field is withheld
 * otherwise. */
export function overflowOffered(
  styleKey: OverflowFieldProps['styleKey'],
  capabilities: readonly string[] | undefined,
): boolean {
  return hasCapability(capabilities, `style.${styleKey}`);
}

export function OverflowField({
  styleKey,
  type,
  path,
  controller,
  ctx,
  capabilities,
  onNavigate,
}: OverflowFieldProps) {
  const base = styleKey === 'overflow' ? enumValues('Overflow') : textOverflowChoices(capabilities);
  return (
    <StyleSelect
      styleKey={styleKey}
      effective={effectiveValueIn(ctx, styleKey)}
      initial={engineDefault(styleKey, type)}
      options={base}
      onCommit={(v) => applyPanelOp(controller, plainTextOp(path, ['style', styleKey], v))}
      onSource={onNavigate}
    />
  );
}
