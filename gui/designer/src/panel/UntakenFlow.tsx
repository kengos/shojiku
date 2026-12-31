// The keys of a container's child layout that the engine lacks, while they are set:
// the gap, the distribution, the alignment, and the ratios of the children. They have
// no control then (`LayoutSection.tsx`), so each shows its value and ×.

import type { EditorController } from '../editor/useEditor';
import { useI18n } from '../i18n/context';
import { boxTargetAt } from './boxTarget';
import { takesKey } from './engineSupport';
import type { ChildSlot } from './layoutModel';
import { NoEffectValues } from './NoEffectValues';
import { type NamedBoxKey, noEffectKeys } from './noEffectValues';

/** The keys of the container itself. */
const FLOW_KEYS = ['gap', 'justifyContent', 'alignItems'] as const;

export function UntakenFlow({
  controller,
  path,
  slots,
  capabilities,
  fallbackFocus,
}: {
  readonly controller: EditorController;
  /** The container's path. */
  readonly path: string;
  /** The children that share the space by their ratios. */
  readonly slots: readonly ChildSlot[];
  readonly capabilities: readonly string[] | undefined;
  /** What takes the focus when the last value goes. */
  readonly fallbackFocus: () => HTMLElement | null;
}) {
  const { t } = useI18n();
  const { read } = controller;
  const untaken = (at: string, keys: readonly NamedBoxKey[]) => {
    const box = boxTargetAt(read, at);
    const lacked = keys.filter((key) => !takesKey(box, key, capabilities));
    return noEffectKeys(t, read, box, lacked);
  };
  // A ratio is named by its place in the row, as its field is.
  const ratios = slots.flatMap((child, index) =>
    untaken(child.path, ['flexGrow']).map((value) => ({
      ...value,
      label: `${value.label} ${index + 1}`,
    })),
  );
  return (
    <NoEffectValues
      controller={controller}
      values={[...untaken(path, FLOW_KEYS), ...ratios]}
      fallbackFocus={fallbackFocus}
    />
  );
}
