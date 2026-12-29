// The 「vertical text & line breaks」 section of a decoration tab: the six
// typesetting keys over the item's own `style`, each a select of the item's own
// value whose unset row names the value the item renders with (`StyleSelect`).
// Which keys a type gets, and which options this engine takes, is
// `typesettingModel`'s; this file only decides what is on screen.
// `typesettingParts` answers `null` when the type gets no key — an empty section
// would be a heading that opens onto nothing — and the two decoration tabs
// (`ItemDecorationSections`, `TableDecorationSections`) wrap what it returns in
// their own `PanelSection`.
//
// The two vertical-only keys hide while the item reads horizontal, and hanging
// punctuation while horizontal spans ignore it — unless the item authors the
// key itself: a value left behind by a switch must stay visible to be cleared.

import type { Op } from '@shojiku/designer-core';
import type { ReactNode } from 'react';
import { useI18n } from '../i18n/context';
import { type CascadeContext, cascadeContext } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { charGridCombineHint, charGridVertical } from './charGridText';
import { engineDefault } from './engineDefaults';
import type { ItemPanelProps } from './itemPanelProps';
import { applyPanelOp } from './model';
import { StyleSelect } from './StyleSelect';
import { styleOptionLabel, type Translate } from './styleLabels';
import { joinParts, type SummaryI18n } from './tableContentSummaries';
import {
  keyActs,
  type TypesettingKey,
  typesettingKeys,
  typesettingOp,
  typesettingOptions,
  UNREADABLE_COMBINE,
  VERTICAL_RL,
} from './typesettingModel';

/** The section's `?`: only where it styles something other than the item's own
 * text — a container's reach its children, a table's every cell. */
function helpKey(type: string): string | undefined {
  if (type === 'container') {
    return 'panel.itemSection.typesetting.inheritHelp';
  }
  return type === 'table' ? 'panel.itemSection.typesetting.tableHelp' : undefined;
}

/** What the section shows, or `null` when the type gets no key on this engine.
 * The caller supplies the heading and the `PanelSection` (the item tab lists it
 * among its sections; a table renders it between its own). */
export interface TypesettingParts {
  readonly summary: string;
  readonly help: string | undefined;
  readonly body: ReactNode;
}

export function typesettingParts(
  props: ItemPanelProps,
  i18n: SummaryI18n,
): TypesettingParts | null {
  const { t } = i18n;
  const { controller, path, view, capabilities } = props;
  const ctx = cascadeContext(controller.read, path, props.floor);
  // A char_grid's direction is its own `writingMode` field, not a style key.
  const vertical =
    view.type === 'char_grid'
      ? charGridVertical(controller.read, path)
      : effectiveValueIn(ctx, 'writingMode').value === VERTICAL_RL;
  const subject = { type: view.type, hasSpans: view.hasSpans, vertical };
  // One predicate over every key the type can take in EITHER mode: shown when
  // the item authors it, or when it is offered and honoured in the mode the
  // item reads now. The state-dependent hides (the vertical-only pair while
  // horizontal, hanging punctuation in horizontal spans) therefore never hide a
  // value the item carries — it must stay visible to be cleared.
  const offered = new Set(typesettingKeys(subject, capabilities));
  const shown = typesettingKeys({ ...subject, vertical: true }, capabilities).filter(
    (key) => effectiveValueIn(ctx, key).own !== '' || (offered.has(key) && keyActs(subject, key)),
  );
  if (shown.length === 0) {
    return null;
  }
  const summary =
    joinParts(
      i18n,
      shown.map((key) => {
        const own = effectiveValueIn(ctx, key).own;
        return own === '' ? '' : styleOptionLabel(t, key, own);
      }),
    ) || t('panel.tableSection.band.unset');
  const help = helpKey(view.type);
  // The engine skips a text `mark:` on a vertical block
  // (`vertical_text_unsupported`), so say so beside the switch that causes it.
  const markHidden = view.type === 'text' && vertical && hasMark(controller.read(path));
  return {
    summary,
    help: help === undefined ? undefined : t(help),
    body: (
      <TypesettingFields
        props={props}
        ctx={ctx}
        keys={shown}
        note={markHidden ? t('panel.itemSection.typesetting.markVertical') : null}
      />
    ),
  };
}

interface TypesettingFieldsProps {
  readonly props: ItemPanelProps;
  readonly ctx: CascadeContext;
  readonly keys: readonly TypesettingKey[];
  readonly note: string | null;
}

function TypesettingFields({ props, ctx, keys, note }: TypesettingFieldsProps) {
  const { t } = useI18n();
  const { controller, path, capabilities } = props;
  const { type } = props.view;
  const dispatch = (op: Op | null) => applyPanelOp(controller, op);
  return (
    <>
      {keys.map((key) => {
        const effective = effectiveValueIn(ctx, key);
        const below =
          type === 'char_grid' && key === 'textCombineUpright'
            ? charGridCombineHint(effective)
            : effective;
        // A combination the grid ignores is no value of its own either: the row
        // then says only that the key is not set.
        const ignored = below.cascade !== effective.cascade;
        return (
          <StyleSelect
            key={key}
            styleKey={key}
            effective={below}
            initial={ignored ? '' : engineDefault(key, type)}
            options={typesettingOptions(key, capabilities, type)}
            optionLabel={(option, unsetRow) => ownOptionLabel(t, key, option, unsetRow)}
            onCommit={(next) => dispatch(typesettingOp(path, key, effective.own, next))}
            onSource={props.onNavigateDefaults}
          />
        );
      })}
      {note === null ? null : <p className="mt-1 text-[11px] leading-relaxed text-muted">{note}</p>}
    </>
  );
}

/** The words for a value in the list. The unreadable `textCombineUpright` says
 * how to get out — pick the unset row, which removes it — naming that row by its
 * own text. The unset row itself keeps the short words: a value from a style, a
 * container or the defaults is not removed by picking it. */
function ownOptionLabel(t: Translate, key: string, option: string, unsetRow: string): string {
  return key === 'textCombineUpright' && option === UNREADABLE_COMBINE
    ? t('panel.itemSection.typesetting.invalidOwn', { notSet: unsetRow })
    : styleOptionLabel(t, key, option);
}

function hasMark(node: unknown): boolean {
  return (
    typeof node === 'object' &&
    node !== null &&
    Object.hasOwn(node, 'mark') &&
    (node as Record<string, unknown>).mark != null
  );
}
