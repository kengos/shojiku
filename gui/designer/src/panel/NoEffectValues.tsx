// The values of a box that have no field where the item stands, one row each: the
// value, that it has no effect, and the button that removes it. Removing one moves
// the focus as the rows of the key catalog do (`clearRow`).

import { useRef } from 'react';
import type { EditorController } from '../editor/useEditor';
import { useI18n } from '../i18n/context';
import type { NoEffectValue } from './noEffectValues';
import { ClearButton } from './schema/ClearButton';
import { NoEffectRow } from './schema/NoEffectRow';
import { clearRow } from './schema/rowFocus';
import { unshownSentence } from './schema/unshown';

export function NoEffectValues({
  controller,
  values,
  fallbackFocus,
}: {
  readonly controller: EditorController;
  readonly values: readonly NoEffectValue[];
  /** What takes the focus when the last row goes. */
  readonly fallbackFocus?: () => HTMLElement | null | undefined;
}) {
  const { t } = useI18n();
  const rows = useRef<HTMLDivElement>(null);
  return values.length === 0 ? null : (
    <div ref={rows} className="mb-2 flex flex-col gap-1">
      {values.map(({ label, said, clear }, index) => (
        <div key={label} data-field-row>
          <NoEffectRow
            label={label}
            words={said ?? unshownSentence(t, 'value')}
            action={
              <ClearButton
                field={label}
                onClear={() =>
                  // The button is only pressed while the rows are mounted.
                  clearRow(
                    rows.current as HTMLDivElement,
                    index,
                    () => controller.apply(clear),
                    fallbackFocus,
                  )
                }
              />
            }
          />
        </div>
      ))}
    </div>
  );
}
