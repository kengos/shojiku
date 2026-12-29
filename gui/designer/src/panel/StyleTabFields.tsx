// The decoration tab's colour FIELD: the labeled swatch the fill/text-colour
// cluster renders (the typography rows are `TypographyFields`).
// `StyleSection.tsx` beside this file composes them with the border editor, the
// line stroke editor and the row-condition rules.
//
// Unset, the swatch shows the colour the item renders with, and the line under it
// says where that colour comes from. A colour the engine starts at comes from no
// place in the document, and the swatch would look the same with it written out,
// so there the line says that the key is not set.

import type { EditorController } from '../editor/useEditor';
import type { DefaultsSection } from '../hooks/useDocViews';
import type { cascadeContext } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { engineDefault } from './engineDefaults';
import { plainTextOp } from './model';
import { PanelColorRow, unreadColor } from './PanelColorRow';
import { UnsetField } from './UnsetField';
import { valueInEffect } from './valueInEffect';

/** One panel color row (text glyph color or box fill): a labeled swatch picker
 * over the color the item renders with. No hand-typed hex. */
export function PanelColorField({
  label,
  styleKey,
  type,
  ctx,
  path,
  controller,
  onNavigate,
}: {
  readonly label: string;
  readonly styleKey: string;
  /** The item's type; left out for a repeat's cell or card, which has none. */
  readonly type?: string;
  readonly ctx: ReturnType<typeof cascadeContext>;
  readonly path: string;
  readonly controller: EditorController;
  readonly onNavigate?: (section: DefaultsSection) => void;
}) {
  const effective = effectiveValueIn(ctx, styleKey);
  const { value, source } = valueInEffect(effective, engineDefault(styleKey, type));
  return (
    <UnsetField
      own={effective.own}
      source={source}
      unread={unreadColor(value)}
      notSet={source === null && value !== ''}
      onSource={onNavigate}
    >
      {(describedBy) => (
        <PanelColorRow
          label={label}
          describedBy={describedBy}
          value={effective.own === '' ? value : effective.own}
          onCommit={(v) => controller.apply(plainTextOp(path, ['style', styleKey], v))}
        />
      )}
    </UnsetField>
  );
}
