// A flowing body's own settings: the space between its stacked items (`gap`, a row
// of the key catalog) and the region it flows in (`box`, relative to the page
// margins; every field empty = the whole area inside the margins, which the line
// under the fields says).

import type { EditorController } from '../editor/useEditor';
import { useI18n } from '../i18n/context';
import { SECTION_TITLE } from '../ui/chrome';
import { readRecord } from '../wire/record';
import { BODY_STEP_PT, regionOps } from './bodyRegion';
import { BoxAxisField } from './boxFields';
import { regionTarget } from './boxTarget';
import { BOX_AXES, display } from './itemView';
import { KeyRows, type KeyRowsProps } from './schema/KeyRows';

export function BodyRegionFields({
  controller,
  path,
  capabilities,
  fallbackFocus,
}: Pick<KeyRowsProps, 'capabilities' | 'fallbackFocus'> & {
  readonly controller: EditorController;
  readonly path: string;
}) {
  const { t } = useI18n();
  // Rendered only for a body `bodyMode` read as flowing, so the map is there.
  const node = readRecord(controller.read, path) as Record<string, unknown>;
  const box = (typeof node.box === 'object' && node.box !== null ? node.box : {}) as Record<
    string,
    unknown
  >;
  return (
    <>
      <KeyRows
        target={{ surface: { kind: 'shape', shape: 'Body.flow' }, path, base: [] }}
        section="flow"
        controller={controller}
        capabilities={capabilities}
        fallbackFocus={fallbackFocus}
      />
      <h3 className={`${SECTION_TITLE} mt-3`}>{t('panel.body.region')}</h3>
      <div className="grid grid-cols-2 gap-2">
        {BOX_AXES.map((axis) => (
          <BoxAxisField
            key={axis}
            label={t(`panel.box.${axis}`)}
            authored={display(box[axis])}
            seed={null}
            step={BODY_STEP_PT}
            axis={axis}
            box={regionTarget(path)}
            controller={controller}
            emptyHint={axis === 'w' || axis === 'h' ? '100%' : undefined}
            complete={(op) => regionOps(controller.read, path, op)}
          />
        ))}
      </div>
      <p className="mt-1 mb-0 text-[11px] text-muted leading-relaxed">
        {t('panel.body.regionHint')}
      </p>
    </>
  );
}
