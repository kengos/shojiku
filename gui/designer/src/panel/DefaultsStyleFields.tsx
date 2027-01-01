// The cascade-root half of `defaults:`: the inherited style keys every item
// falls back to (the base-text section), as rows of the key catalog (`styleRowList`,
// `StylePlaceRows`) over the live document: one root-addressed op per edit (AI parity,
// no direct mutation).
//
// A row without a value shows, in gray, what the engine starts the key at: the value of
// the catalog, and for the font the host's, since the engine takes it from the locale
// pack. A key the engine lacks there has a row only while the document sets it, to be
// seen and removed; the two sentences around the rows then have nothing to say.

import { useRef } from 'react';
import type { EditorController } from '../editor/useEditor';
import { useI18n } from '../i18n/context';
import { applyPanelOp } from './model';
import { StylePlaceRows } from './StylePlaceRows';
import { type FieldEdit, fieldEditOp, partValues } from './schema/fieldEdit';
import { emptyWord } from './schema/keyWords';
import {
  type StyleRowList,
  type StyleRowSource,
  styleRowList,
  takesStyle,
} from './schema/styleRowList';
import type { Translate } from './styleLabels';

/** The body size this surface RECOMMENDS for a document. The engine's own
 * fallback is 10pt — right for a fallback, small for body copy — so the section
 * names a readable size (≈14px on screen) and offers one click to author it.
 * It is a suggestion the user applies, never a value the GUI writes on its own:
 * an untouched document still renders at the engine default. */
const RECOMMENDED_FONT_SIZE = 10.5;

/** Where the style is in the document, and as the kind of place it is. */
const BASE = ['defaults', 'style'];
const SURFACE = { kind: 'defaultsStyle' } as const;

export interface DefaultsStyleFieldsProps {
  readonly controller: EditorController;
  readonly fontFamilies: readonly string[];
  /** The locale's default font face, which an unset font shows. Absent → that row
   * says that it is the locale's. */
  readonly defaultFontFamily?: string;
  /** The engine's capability keys; `undefined` = all (see `hasCapability`). */
  readonly capabilities?: readonly string[];
}

/** The rows, with the font the document starts at, which the catalog does not know. */
function baseTextRows(
  t: Translate,
  source: Pick<StyleRowSource, 'own' | 'capabilities' | 'fontFamilies'>,
  defaultFontFamily: string | undefined,
): StyleRowList {
  const rows = styleRowList(t, {
    ...source,
    surface: SURFACE,
    // An item may run its text another way than the document does.
    vertical: undefined,
    unset: 'initial',
  });
  const isFont = (key: string) => key === 'fontFamily';
  return {
    ...rows,
    fields: rows.fields.map((field) =>
      isFont(field.key) ? { ...field, initial: defaultFontFamily } : field,
    ),
    context: {
      ...rows.context,
      emptyWord: (key) =>
        isFont(key) ? t('defaults.familyPlaceholder') : emptyWord(t, rows.context.shape, key),
    },
  };
}

/** The document-settings section: the rows, introduced by what an untouched one MEANS
 * and closed by the recommended-size hint. */
export function DefaultsStyleSection({
  controller,
  fontFamilies,
  defaultFontFamily,
  capabilities,
}: DefaultsStyleFieldsProps) {
  const { t } = useI18n();
  const section = useRef<HTMLDivElement>(null);
  const own = partValues({ defaults: controller.read('defaults') }, BASE);
  if (own === undefined) {
    return null;
  }
  const taken = takesStyle(SURFACE, capabilities);
  const onEdit = (edit: FieldEdit) => applyPanelOp(controller, fieldEditOp(undefined, BASE, edit));
  return (
    <div ref={section} tabIndex={-1}>
      {/* What an untouched field MEANS — the question this surface's old
          default tags raised without answering: nothing here is authored until
          you change it, and an unchanged key is not written to the file. */}
      {taken ? <p className="mt-0 mb-3 text-sm text-muted">{t('defaults.styleIntro')}</p> : null}
      <StylePlaceRows
        place={baseTextRows(t, { own, capabilities, fontFamilies }, defaultFontFamily)}
        onEdit={onEdit}
        // On an engine that takes no default text, the last × leaves no field.
        fallbackFocus={() => section.current}
      />
      {taken ? (
        <p className="mt-1 mb-0 text-sm text-muted">
          {t('defaults.sizeHint', { size: RECOMMENDED_FONT_SIZE })}{' '}
          <button
            type="button"
            className="cursor-pointer border-0 bg-transparent p-0 text-accent underline"
            onClick={() => onEdit({ keys: ['fontSize'], value: RECOMMENDED_FONT_SIZE })}
          >
            {t('defaults.sizeApply', { size: RECOMMENDED_FONT_SIZE })}
          </button>
        </p>
      ) : null}
    </div>
  );
}
