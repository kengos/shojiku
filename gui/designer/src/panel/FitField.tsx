// How an image fills its box — the `fit` picker an image ITEM and an image table
// COLUMN share (the engine's one `ImageFit` enum serves both). Each option names
// its result in words and draws it: a frame with the picture inside, filling it,
// stretched across it, or at its own size. Picking is safe, typing is not — and a
// word like "cover" does not say whether the edges are cut.
//
// The picker alone, `FitSelect`, is the control of the item's row
// (`schema/composites.tsx`); `FitField` puts a label above it for the column.
//
// The empty row is the engine default (`contain`) said out loud, and picking it
// clears the key. `cover` and `none` are offered only where the engine declares
// them (`fitChoices`); one already authored still shows by name, marked
// as not drawn by this engine.

import { enumValues } from '@shojiku/designer-core';
import { choiceLabel } from '../i18n/choiceLabel';
import { useI18n } from '../i18n/context';
import { FIELD_LABEL } from '../ui/chrome';
import { Select, type SelectOption } from '../ui/Select';
import { fitChoices } from './valueChoices';

/** The picture's rectangle per mode, inside a 26×18 frame at (1,1). The rows
 * are in the order the field lists the modes. */
const PICTURE: Readonly<Record<string, readonly [number, number, number, number]>> = {
  contain: [7, 3, 14, 14],
  cover: [1, 1, 26, 18],
  stretch: [1, 1, 26, 18],
  none: [10, 7, 8, 6],
};

/** The engine's modes in `PICTURE`'s order, then any without a picture. */
function fitModes(): readonly string[] {
  const modes = enumValues('ImageFit');
  const drawn = Object.keys(PICTURE);
  return [
    ...drawn.filter((mode) => modes.includes(mode)),
    ...modes.filter((mode) => !drawn.includes(mode)),
  ];
}

function FitGlyph({ mode }: { readonly mode: string }) {
  const [x, y, w, h] = PICTURE[mode];
  return (
    <svg width="28" height="20" viewBox="0 0 28 20" aria-hidden="true" className="shrink-0">
      <rect x={x} y={y} width={w} height={h} className="fill-accent opacity-50" />
      <rect x="1" y="1" width="26" height="18" className="fill-none stroke-current" />
      {mode === 'stretch' ? (
        <path d="M5 10h18M8 7l-3 3 3 3M20 7l3 3-3 3" className="fill-none stroke-current" />
      ) : null}
    </svg>
  );
}

interface FitSelectProps {
  /** The field's name. */
  readonly label: string;
  /** The authored `fit` ('' when unset). */
  readonly value: string;
  readonly capabilities: readonly string[] | undefined;
  /** The picked wire value; '' = back to the default (clear the key). */
  readonly onCommit: (value: string) => void;
}

export function FitSelect({ label, value, capabilities, onCommit }: FitSelectProps) {
  const { t } = useI18n();
  const all = fitModes();
  const offered = fitChoices(capabilities);
  const modes = all.filter((mode) => offered.includes(mode));
  const option = (mode: string, label: string): SelectOption => ({
    value: mode,
    label,
    icon: Object.hasOwn(PICTURE, mode) ? <FitGlyph mode={mode} /> : undefined,
  });
  const options: SelectOption[] = [
    { value: '', label: t('panel.fit.default') },
    ...modes.map((mode) => option(mode, choiceLabel(t, 'panel.fit', mode))),
  ];
  // A mode the document already has but this engine does not draw keeps its
  // name, and says so rather than reading as a raw spelling.
  const authored = all.find((mode) => mode === value && !modes.includes(mode));
  if (authored !== undefined) {
    options.push(
      option(authored, t('panel.fit.unsupported', { mode: t(`panel.fit.${authored}`) })),
    );
  }
  return <Select value={value} options={options} onChange={onCommit} label={label} />;
}

export function FitField(props: Omit<FitSelectProps, 'label'>) {
  const { t } = useI18n();
  const label = t('panel.field.fit');
  return (
    <div className="mb-2 flex flex-col gap-1">
      <span className={FIELD_LABEL}>{label}</span>
      <FitSelect label={label} {...props} />
    </div>
  );
}
