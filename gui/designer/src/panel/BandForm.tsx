// The form a header/footer band selection opens: which pages the band prints
// on, how tall it is, and removing it (`BandDelete`). Before this existed a band was readable in the layer
// tree and editable nowhere — not even in the 13 bundled presets that author
// one — so `repeat`/`height` could only ever be changed by hand-editing YAML.
//
// It is `CellPanel`'s third arm, beside a table COLUMN and a header GROUP: the
// three selections in the editor that have no `type:` of their own and so
// cannot build an `ItemView`.

import { enumValues, type Op } from '@shojiku/designer-core';
import type { EditorController } from '../editor/useEditor';
import { choiceLabel } from '../i18n/choiceLabel';
import { useI18n } from '../i18n/context';
import { BAND_LABEL_KEYS, type BandName } from '../insert/bandCreate';
import { PANEL, SECTION_TITLE } from '../ui/chrome';
import { BandDelete } from './BandDelete';
import {
  bandHeightOp,
  bandHeightStepOp,
  bandHeightSteppable,
  bandRepeatOp,
  effectiveRepeat,
  isKnownRepeat,
  readBandView,
} from './bandModel';
import { Field } from './fields';
import { applyPanelOp } from './model';
import { StepperField } from './StepperField';

export interface BandFormProps {
  readonly controller: EditorController;
  /** The band's structural path (`sections.header` / `sections.footer`). */
  readonly path: string;
  readonly band: BandName;
}

export function BandForm({ controller, path, band }: BandFormProps) {
  const { t } = useI18n();
  const view = readBandView(controller.read(path));
  const dispatch = (op: Op | null) => {
    applyPanelOp(controller, op);
  };
  // The document's own value keeps a seat even when it is not one of the
  // engine's modes: an older/newer file's mode stays visible and
  // selected rather than being silently displayed as the default.
  const current = effectiveRepeat(view.repeat);
  const repeats = enumValues('Repeat');
  const options = isKnownRepeat(current) ? repeats : [current, ...repeats];
  return (
    <aside className={PANEL} aria-label={t('panel.title')}>
      <section>
        <h3 className={SECTION_TITLE}>{t(BAND_LABEL_KEYS[band])}</h3>
        <Field label={t('panel.band.repeat')}>
          <select
            className="w-full rounded-md border border-border bg-surface px-2 py-1.5 text-text"
            value={current}
            onChange={(event) =>
              dispatch(bandRepeatOp(path, view.repeat, event.currentTarget.value))
            }
          >
            {options.map((option) => (
              <option key={option} value={option}>
                {choiceLabel(t, 'panel.band.repeat', option)}
              </option>
            ))}
          </select>
        </Field>
        <StepperField
          label={t('panel.band.height')}
          value={view.height}
          unit="pt"
          canStep={bandHeightSteppable(view.height)}
          onCommit={(raw) => dispatch(bandHeightOp(path, raw))}
          onStep={(dir) => dispatch(bandHeightStepOp(path, view.height, dir))}
        />
        <p className="m-0 text-sm text-muted">{t('panel.band.heightHint')}</p>
        <BandDelete controller={controller} path={path} band={band} />
      </section>
    </aside>
  );
}
