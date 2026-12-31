// The placement tab's section of an item's spacing: inner padding and outer margin.
// Offered on the types and sides where the engine honours them (`styleSurfaces`,
// `edgeRules`) and behind the engine's own capability keys.

import { useI18n } from '../i18n/context';
import type { BoxTarget } from './boxTarget';
import { EdgeFields } from './EdgeFields';
import { type EdgeView, readEdge } from './edgeModel';
import { edgeRules, horizontalOnly } from './edgeRules';
import { hasCapability, type ItemPanelProps } from './itemPanelProps';
import { PanelSection } from './PanelSection';
import type { Placement } from './placementModel';
import { paddingOffered } from './styleSurfaces';
import { joinParts, lengthText } from './tableContentSummaries';

type Props = ItemPanelProps & {
  readonly placement: Placement;
  /** The box of the item. */
  readonly box: BoxTarget;
};

/** What an edge value says while its section is closed: one length, or `''`
 * when it is unset or differs per side. */
function edgeText(view: EdgeView): string {
  return view.mode === 'uniform' ? lengthText(view.uniform) : '';
}

export function SpacingSection(props: Props) {
  const i18n = useI18n();
  const { t } = i18n;
  const { controller, path, view, capabilities, placement, box } = props;
  const node = controller.read(path);
  const hOnly = horizontalOnly(view.type, placement);
  const padding = paddingOffered(view.type, capabilities);
  const margin = hasCapability(capabilities, 'box.margin');
  const paddingView = readEdge(node, 'padding');
  const marginView = readEdge(node, 'margin');
  const perSide = (v: EdgeView) => (v.mode === 'perSide' ? t('panel.edge.perSide') : edgeText(v));
  const spacingSummary = joinParts(i18n, [
    padding && paddingView.mode !== 'none'
      ? `${t('panel.edge.padding')} ${perSide(paddingView)}`.trim()
      : '',
    margin && marginView.mode !== 'none'
      ? `${t('panel.edge.margin')} ${perSide(marginView)}`.trim()
      : '',
  ]);
  return padding || margin ? (
    <PanelSection
      id="item.spacing"
      title={t('panel.edge.title')}
      summary={spacingSummary === '' ? t('panel.tableSection.none') : spacingSummary}
      help={hOnly ? t('panel.edge.tableHelp') : t('panel.edge.help')}
    >
      {padding ? (
        <EdgeFields
          controller={controller}
          box={box}
          edgeKey="padding"
          rules={edgeRules('padding', view.type, placement)}
        />
      ) : null}
      {margin ? (
        <EdgeFields
          controller={controller}
          box={box}
          edgeKey="margin"
          rules={edgeRules('margin', view.type, placement)}
        />
      ) : null}
    </PanelSection>
  ) : null;
}
