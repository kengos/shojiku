// What the unified Create/Update style form COMMITS (the document-settings
// styles section's CRUD form): a Modal carrying the style name AND every
// style key, which replaces the old name-only create + the narrow
// section-rail inline field expansion (the layout breakage this form exists to fix —
// the Modal's own width escapes the rail). Its edits are wire values kept in local
// state (`WireEdits`); NOTHING writes to the document until Save, which dispatches ONE
// `applyAll` (one undo step): create authors the whole entry, update writes only the
// CHANGED keys (untouched ones, per-side border maps among them, stay byte-intact). The
// form closes once that edit lands. When the plan or the document refuses it, the form
// stays open with the edits and says why (`notice`, a catalog key).
//
// The keys are rows of the key catalog (`styleRowList`) laid out by `StylePlaceRows`. A
// style is a fragment, so a row without a value shows none.
//
// The name row is `StyleNameField` (create authors it, IME-guarded; an existing
// name is read-only — a rename rewrites every reference and stays the row's
// overflow-menu action). Every document-derived value renders as escaped TEXT; the
// live preview chip's look comes only from `stylePreview` (the CSSOM is the safety
// boundary for untrusted colour/family strings), never string-built CSS.

import { useRef, useState } from 'react';
import { EDIT_REFUSAL_KEY } from '../editor/editRefusal';
import type { EditorController } from '../editor/useEditor';
import { useI18n } from '../i18n/context';
import { PREVIEW_CHIP, stylePreview } from '../styles/preview';
import type { StyleUsage } from '../styles/usage';
import { Button } from '../ui/Button';
import { FIELD_LABEL } from '../ui/chrome';
import { Modal } from '../ui/Modal';
import { StyleNameField } from './StyleNameField';
import { StylePlaceRows } from './StylePlaceRows';
import type { FieldEdit } from './schema/fieldEdit';
import { firstControl } from './schema/rowFocus';
import { styleRowList } from './schema/styleRowList';
import { createStyleWithFieldsOps, updateStyleFieldsOps, type WireEdits } from './styleFieldOps';
import { REFUSAL_MESSAGE_KEY, type StyleOpPlan } from './stylePlan';
import { mostStyles, styleDisplay } from './stylesModel';

type StyleFormProps = {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly controller: EditorController;
  /** The registry names — the create duplicate/empty/cap guard. */
  readonly existingNames: readonly string[];
  readonly fontFamilies?: readonly string[];
  /** The engine's capability keys; `undefined` = all (see `hasCapability`). */
  readonly capabilities?: readonly string[];
} & (
  | { readonly mode: 'create' }
  | {
      readonly mode: 'update';
      /** The style being edited (read-only in the form; rename is the row menu). */
      readonly name: string;
      /** Its own map as authored (from `readStylesView`). */
      readonly values: Readonly<Record<string, unknown>>;
      /** Usage index for the impact line (`null` = unknown → no line). */
      readonly usage: StyleUsage | null;
    }
);

export function StyleForm(props: StyleFormProps) {
  const { open, onClose, controller, existingNames, fontFamilies = [], capabilities } = props;
  const { t } = useI18n();
  const [nameInput, setNameInput] = useState('');
  const [edits, setEdits] = useState<WireEdits>({});
  const [notice, setNotice] = useState<string | null>(null);
  const nameRow = useRef<HTMLDivElement>(null);

  const isCreate = props.mode === 'create';
  const saved = props.mode === 'update' ? props.values : {};
  const name = isCreate ? nameInput : props.name;
  const impact =
    props.mode === 'update' && props.usage !== null
      ? (props.usage.refs.get(props.name)?.length ?? 0)
      : 0;

  const values = { ...saved, ...edits };
  const place = styleRowList(t, {
    surface: { kind: 'style' },
    own: values,
    capabilities,
    // The direction of the text is up to the item the style is put on.
    vertical: undefined,
    unset: 'blank',
    fontFamilies,
  });
  const onEdit = ({ keys: [key], value }: FieldEdit) => {
    // Computed-key spread (CreateDataProperty) — never `edits[key] = …`, which
    // would fire a `__proto__` setter on a hostile key.
    setEdits((current) => ({ ...current, [key]: value }));
  };

  const submit = () => {
    const plan: StyleOpPlan = isCreate
      ? createStyleWithFieldsOps(nameInput, edits, existingNames)
      : updateStyleFieldsOps(props.name, edits, saved);
    if (!plan.ok) {
      setNotice(REFUSAL_MESSAGE_KEY[plan.reason]);
      return;
    }
    // An update with no touched field is an inert no-op — skip the empty batch
    // so it never lands a blank undo step.
    if (plan.ops.length > 0) {
      const result = controller.applyAll(plan.ops);
      if (!result.ok) {
        setNotice(EDIT_REFUSAL_KEY[result.error.code]);
        return;
      }
    }
    onClose();
  };

  const previewText = name.length > 0 ? name : t('styles.namePlaceholder');

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isCreate ? t('styles.newStyle') : t('styles.editTitle')}
      closeLabel={t('help.close')}
      footer={
        <>
          <Button onClick={onClose}>{t('styles.cancel')}</Button>
          <Button variant="primary" onClick={submit}>
            {t('styles.save')}
          </Button>
        </>
      }
    >
      {notice !== null ? (
        <output className="mb-2 block rounded-md bg-error-bg px-2 py-0.5 text-sm text-error-text">
          {t(notice, { max: mostStyles() })}
        </output>
      ) : null}

      {props.mode === 'update' && impact > 0 ? (
        <p className="m-0 text-sm text-muted">{t('styleCapture.impact', { n: impact })}</p>
      ) : null}

      <div ref={nameRow}>
        <StyleNameField
          isCreate={isCreate}
          value={name}
          onChange={setNameInput}
          onSubmit={submit}
        />
      </div>

      <hr className="my-1 border-0 border-t border-border" />

      <StylePlaceRows
        place={place}
        onEdit={onEdit}
        // Asked after a click on a row, so the form is mounted.
        fallbackFocus={() => firstControl(nameRow.current as HTMLElement)}
      />

      <div>
        <p className={`${FIELD_LABEL} mt-1`}>{t('docSettings.preview')}</p>
        <div className="rounded-md border border-border bg-surface p-3">
          <span
            className={`${PREVIEW_CHIP} inline-block break-words px-2 py-1`}
            style={stylePreview(styleDisplay(values))}
          >
            {previewText}
          </span>
        </div>
      </div>
    </Modal>
  );
}
