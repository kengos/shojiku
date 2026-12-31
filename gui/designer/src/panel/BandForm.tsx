// The form a header/footer band selection opens: the rows of the band's keys from
// the key catalog (which pages it prints on, how tall it is), and removing it
// (`BandDelete`).
//
// It is `CellPanel`'s third arm, beside a table COLUMN and a header GROUP: the
// three selections in the editor that have no `type:` of their own and so
// cannot build an `ItemView`.

import { useRef } from 'react';
import type { EditorController } from '../editor/useEditor';
import { useI18n } from '../i18n/context';
import { BAND_LABEL_KEYS, type BandName } from '../insert/bandCreate';
import { PANEL, SECTION_TITLE } from '../ui/chrome';
import { BandDelete } from './BandDelete';
import { KeyRows } from './schema/KeyRows';
import { firstControl } from './schema/rowFocus';

export interface BandFormProps {
  readonly controller: EditorController;
  /** The band's structural path (`sections.header` / `sections.footer`). */
  readonly path: string;
  readonly band: BandName;
  readonly capabilities: readonly string[] | undefined;
}

export function BandForm({ controller, path, band, capabilities }: BandFormProps) {
  const { t } = useI18n();
  const section = useRef<HTMLElement>(null);
  const rows = {
    target: { surface: { kind: 'shape', shape: 'Band' }, path, base: [] },
    controller,
    capabilities,
    // Asked after a click on a row, so the section is mounted.
    fallbackFocus: () => firstControl(section.current as HTMLElement),
  } as const;
  return (
    <aside className={PANEL} aria-label={t('panel.title')}>
      <section ref={section}>
        <h3 className={SECTION_TITLE}>{t(BAND_LABEL_KEYS[band])}</h3>
        <KeyRows {...rows} section="band" />
        <KeyRows {...rows} />
        <BandDelete controller={controller} path={path} band={band} />
      </section>
    </aside>
  );
}
