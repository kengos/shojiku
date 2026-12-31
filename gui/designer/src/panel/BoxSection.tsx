// The placement tab, composed PARENT-FIRST: the parent-container card (when the
// DIRECT parent is a container), then the item's own placement (`OwnPlacement.tsx`),
// then — for a container — its own child-layout section, and last the keys
// of the box that have no control of their own (`KeyRows`). Exactly one parent level
// (the card's select-parent jumps further up).

import { useRef } from 'react';
import { useI18n } from '../i18n/context';
import { BTN_SM, SECTION_TITLE } from '../ui/chrome';
import { boxTarget } from './boxTarget';
import { CharGridSection } from './CharGridSection';
import { CHAR_GRID_CAPABILITY, CHAR_GRID_TYPE, readCharGrid } from './charGrid';
import { readCharGridInk } from './charGridInk';
import { horizontalOnly } from './edgeRules';
import type { ItemPanelProps } from './itemPanelProps';
import { hasCapability } from './itemPanelProps';
import { LayoutSection } from './LayoutSection';
import { containerLayoutFor, parentContainerOf } from './layoutModel';
import { OwnPlacement } from './OwnPlacement';
import { ParentContainerCard } from './ParentContainerCard';
import { placementFor } from './placementModel';
import { SizeLimitsSection } from './SizeLimitsSection';
import { SpacingSection } from './SpacingSection';
import { KeyRows } from './schema/KeyRows';

/** The box steppers' fallback increment when the canvas grid is off. */
const FALLBACK_STEP_PT = 1;

export function BoxSection(props: ItemPanelProps) {
  const { t } = useI18n();
  const ownBox = useRef<HTMLElement>(null);
  const { controller, path, view, gridStep } = props;
  const step = gridStep > 0 ? gridStep : FALLBACK_STEP_PT;
  const placement = placementFor(controller.read, path);
  const parentPath = parentContainerOf(controller.read, path);
  const parentLayout = parentPath === null ? null : containerLayoutFor(controller.read, parentPath);
  const ownLayout = containerLayoutFor(controller.read, path);
  const box = boxTarget(path, view.type);
  // Asked after a click on a row, so the section is mounted. Its fields of the width
  // and the height are there but on an engine that takes no box on the item; its `?`
  // always is.
  const firstField = () => {
    const own = ownBox.current as HTMLElement;
    return (
      own.querySelector<HTMLElement>('input:not([type="radio"]):not(:disabled)') ??
      own.querySelector<HTMLElement>('button')
    );
  };
  const parentCard =
    parentPath !== null && parentLayout !== null ? (
      <ParentContainerCard
        controller={controller}
        path={parentPath}
        layout={parentLayout}
        childPath={path}
        onSelectParent={props.onSelectPath}
        onHighlight={props.onHighlight}
        capabilities={props.capabilities}
        fallbackFocus={firstField}
      />
    ) : null;
  const childLayout =
    ownLayout !== null ? (
      <section className="mt-3">
        <h3 className={SECTION_TITLE}>{t('panel.layout.children')}</h3>
        <LayoutSection
          controller={controller}
          path={path}
          layout={ownLayout}
          capabilities={props.capabilities}
        />
      </section>
    ) : null;
  // Manuscript paper is sized by its CELLS, not by `box.w` — so the controls
  // that actually resize it sit directly under the box fields, on the tab an
  // author reaches for when they want it bigger. Gated: an engine without the
  // capability parse-rejects a char_grid outright.
  const charGrid =
    view.type === CHAR_GRID_TYPE && hasCapability(props.capabilities, CHAR_GRID_CAPABILITY) ? (
      <CharGridSection
        view={readCharGrid(controller.read, path)}
        ink={readCharGridInk(controller.read, path)}
        controller={controller}
        path={path}
        gridStep={gridStep}
        capabilities={props.capabilities}
      />
    ) : null;
  // The keyboard-reachable wrap-in-container (the canvas/tree right-click's
  // companion): wrap this item in a new container. Present only when the
  // Designer passed the handler (a wrappable, item-list selection).
  const wrapAction =
    props.onWrap !== undefined ? (
      <button type="button" className={`${BTN_SM} mt-3`} onClick={() => props.onWrap?.(path)}>
        {t('contextMenu.wrap')}
      </button>
    ) : null;

  // Spacing and size limits, as collapsible sections under the box fields.
  const spacing = (
    <>
      <SpacingSection {...props} box={box} placement={placement} whenSectionGoes={firstField} />
      <SizeLimitsSection
        target={box}
        horizontalOnly={horizontalOnly(view.type, placement)}
        controller={controller}
        capabilities={props.capabilities}
        gridStep={step}
        whenSectionGoes={firstField}
      />
    </>
  );
  // The keys of the box no control above edits, under a title that tells them from
  // those of the item, which can stand right below.
  const more = (
    <KeyRows
      target={box}
      controller={controller}
      capabilities={props.capabilities}
      titleKeys={{ plain: 'panel.schema.more.box', set: 'panel.schema.moreSet.box' }}
      fallbackFocus={firstField}
    />
  );

  return (
    <div>
      {parentCard}
      <OwnPlacement
        {...props}
        sectionRef={ownBox}
        box={box}
        placement={placement}
        step={step}
        isContainer={ownLayout !== null}
        inContainer={parentLayout !== null}
        fallbackFocus={firstField}
      />
      {charGrid}
      {spacing}
      {childLayout}
      {more}
      {wrapAction}
    </div>
  );
}
