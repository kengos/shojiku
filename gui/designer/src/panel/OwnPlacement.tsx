// The item's OWN placement on the placement tab: the heading and its `?`, the
// auto⇄fixed segment or the caption of the placement's kind, the ellipse's anchor
// and the four box fields. The per-axis widgets and the segment live in
// `boxFields.tsx`, and which fields are read-only in `BoxAxisGrid.tsx`.

import type { RefObject } from 'react';
import { useI18n } from '../i18n/context';
import { BoxAxisGrid } from './BoxAxisGrid';
import { BoxHint, PlacementSegment } from './boxFields';
import type { BoxTarget } from './boxTarget';
import { EllipseAnchorField } from './EllipseAnchorField';
import { anchorHidesCoords } from './ellipseAnchor';
import { takesObject } from './engineSupport';
import type { ItemPanelProps } from './itemPanelProps';
import { BOX_AXES } from './itemView';
import { NoEffectValues } from './NoEffectValues';
import { noEffectKeys } from './noEffectValues';
import { HelpfulHeading } from './panelHelpers';
import { resolvePlacement } from './placementGeometry';
import type { Placement } from './placementModel';

export interface OwnPlacementProps extends ItemPanelProps {
  /** The section, for its owner to find a field in. */
  readonly sectionRef: RefObject<HTMLElement | null>;
  /** The box of the item. */
  readonly box: BoxTarget;
  readonly placement: Placement;
  /** What one press of ▲▼ moves a field by. */
  readonly step: number;
  /** The item lays out children of its own. */
  readonly isContainer: boolean;
  /** The item's direct parent is a container. */
  readonly inContainer: boolean;
  /** What takes the focus when the last value without a field goes. */
  readonly fallbackFocus: () => HTMLElement | null | undefined;
}

/** In place of the fields, for an item the engine takes no box on. */
function UntakenBox({ controller, box, fallbackFocus }: OwnPlacementProps) {
  const { t } = useI18n();
  const values = noEffectKeys(t, controller.read, box, BOX_AXES);
  return values.length === 0 ? (
    <p className="m-0 text-sm text-muted">{t('panel.layout.tracks.unsupported')}</p>
  ) : (
    <NoEffectValues controller={controller} values={values} fallbackFocus={fallbackFocus} />
  );
}

export function OwnPlacement(props: OwnPlacementProps) {
  const { t } = useI18n();
  const { controller, path, view, geometry, placement, step, isContainer, inContainer } = props;
  // The mock's self-explaining titles: a container's own coordinates are
  // "the container's own placement" / a container child's "this element's placement" —
  // the plain "placement" heading stays for everything else.
  const sectionTitle = isContainer
    ? t('panel.layout.ownPlacement')
    : inContainer
      ? t('panel.layout.itemPlacement')
      : t('panel.section.box');
  // The `?` on this tab, and WHICH frame it names. `x`/`y` are an offset from the
  // PARENT BOX ORIGIN (docs/engine/box.md), which is the margin box only for a
  // band or absolute-body child (`coordinate`) and for a flow child's x — there
  // the canvas guide IS the rectangle the numbers start from, and the sheet is
  // what warns. A container child (`pinnable`) and a sub-template item (`plain`)
  // measure from their container instead, and `child_overflow` warns against it,
  // so telling them the margin rectangle is their origin would re-create this
  // cycle's own misconception one nesting level down — with a drawn rectangle
  // now reinforcing it.
  const pageFramed = placement.kind === 'coordinate' || placement.kind === 'flow';
  const heading = (
    <HelpfulHeading
      title={sectionTitle}
      topic={pageFramed ? 'placement' : 'placementChild'}
      onOpenGlossary={props.onOpenGlossary}
    />
  );
  // An ANCHORED ellipse takes its position from the item it circles — the engine
  // never reads `box.x`/`box.y` — so the two coordinate fields are withheld and
  // the anchor control says where it sits instead. Its SIZE is still its own.
  const noCoords = anchorHidesCoords(controller.read, view.type, path);
  // Plain items (sub-templates, `line`, section roots, hostile docs) keep the
  // flat authored-only fields — no mode, no resolved seeding.
  const flat = placement.kind === 'plain';
  const resolved = resolvePlacement(geometry ?? null, controller.read, path, placement);

  if (!takesObject(props.box, props.capabilities)) {
    return (
      <section ref={props.sectionRef}>
        {heading}
        <UntakenBox {...props} />
      </section>
    );
  }
  return (
    <section ref={props.sectionRef}>
      {heading}
      {placement.kind === 'pinnable' ? (
        <PlacementSegment
          placement={placement}
          resolved={resolved}
          fresh={geometry?.fresh === true}
          controller={controller}
          path={path}
        />
      ) : null}
      {placement.kind === 'coordinate' ? (
        <p className="mb-2 text-[11px] leading-relaxed text-muted">
          {t('panel.placement.caption.coordinate')}
        </p>
      ) : null}
      <EllipseAnchorField {...props} />
      <BoxAxisGrid
        view={view}
        box={props.box}
        controller={controller}
        step={step}
        placement={placement}
        resolved={resolved}
        noCoords={noCoords}
        flat={flat}
      />
      <BoxHint placement={placement} />
    </section>
  );
}
