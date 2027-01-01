// The placement tab's section of an item's spacing: inner padding and outer margin.
// Offered on the types and sides where the engine honours them (`styleSurfaces`,
// `edgeRules`) and behind the engine's own capability keys.

import { useRef } from 'react';
import { useI18n } from '../i18n/context';
import type { BoxTarget } from './boxTarget';
import { EdgeFields } from './EdgeFields';
import { EDGE_KEYS, EDGE_SIDES, type EdgeView, readEdge } from './edgeModel';
import { edgeRules, horizontalOnly } from './edgeRules';
import { takesKey } from './engineSupport';
import type { ItemPanelProps } from './itemPanelProps';
import { NoEffectValues } from './NoEffectValues';
import { noEffectKeys, noEffectSides } from './noEffectValues';
import { PanelSection, sectionToggle } from './PanelSection';
import type { Placement } from './placementModel';
import { paddingOffered } from './styleSurfaces';
import { joinParts, lengthText } from './tableContentSummaries';

type Props = ItemPanelProps & {
  readonly placement: Placement;
  /** The box of the item. */
  readonly box: BoxTarget;
  /** What takes the focus where the section goes away with its last value. */
  readonly whenSectionGoes: () => HTMLElement | null | undefined;
};

/** What an edge value says while its section is closed: one length, or `''`
 * when it is unset or differs per side. */
function edgeText(view: EdgeView): string {
  return view.mode === 'uniform' ? lengthText(view.uniform) : '';
}

export function SpacingSection(props: Props) {
  const i18n = useI18n();
  const fields = useRef<HTMLDivElement>(null);
  const { t } = i18n;
  const { controller, path, view, capabilities, placement, box } = props;
  const node = controller.read(path);
  const hOnly = horizontalOnly(view.type, placement);
  const padding = paddingOffered(view.type, capabilities);
  const margin = takesKey(box, 'margin', capabilities);
  const rules = {
    padding: edgeRules('padding', view.type, placement, capabilities),
    margin: edgeRules('margin', view.type, placement, capabilities),
  };
  // What has no field: the whole key, or the sides that do nothing here.
  const noEffect = EDGE_KEYS.flatMap((key) =>
    (key === 'padding' ? padding : margin)
      ? noEffectSides(
          t,
          controller.read,
          box,
          key,
          EDGE_SIDES.filter((side) => !rules[key].sides.includes(side)),
        )
      : noEffectKeys(t, controller.read, box, [key]),
  );
  const paddingView = readEdge(node, 'padding');
  const marginView = readEdge(node, 'margin');
  const perSide = (v: EdgeView) => (v.mode === 'perSide' ? t('panel.edge.perSide') : edgeText(v));
  const spacingSummary = joinParts(i18n, [
    paddingView.mode !== 'none' ? `${t('panel.edge.padding')} ${perSide(paddingView)}`.trim() : '',
    marginView.mode !== 'none' ? `${t('panel.edge.margin')} ${perSide(marginView)}`.trim() : '',
  ]);
  return padding || margin || noEffect.length > 0 ? (
    <PanelSection
      id="item.spacing"
      title={t('panel.edge.title')}
      summary={spacingSummary === '' ? t('panel.tableSection.none') : spacingSummary}
      help={hOnly ? t('panel.edge.tableHelp') : t('panel.edge.help')}
    >
      <div ref={fields}>
        {padding ? (
          <EdgeFields controller={controller} box={box} edgeKey="padding" rules={rules.padding} />
        ) : null}
        {margin ? (
          <EdgeFields controller={controller} box={box} edgeKey="margin" rules={rules.margin} />
        ) : null}
        <NoEffectValues
          controller={controller}
          values={noEffect}
          fallbackFocus={() =>
            fields.current === null ? props.whenSectionGoes() : sectionToggle(fields.current)
          }
        />
      </div>
    </PanelSection>
  ) : null;
}
