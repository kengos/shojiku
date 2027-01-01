// How many columns and rows a grid child covers (`box.columnSpan` /
// `box.rowSpan`) — the Excel merge-cells analog, on the CHILD's own placement tab
// because a span is the child's property. Shown only for a child the grid lays
// out (a positioned child or a `line` occupies no cell) and only against an
// engine that reads spans. The default removes the key; a column
// span is capped at the grid's column count (the engine clamps past it with
// `grid_span_clamped`), a row span at the most the engine takes.

import { keyBounds, type Op } from '@shojiku/designer-core';
import type { EditorController } from '../editor/useEditor';
import { useI18n } from '../i18n/context';
import { SECTION_TITLE } from '../ui/chrome';
import { readRecord } from '../wire/record';
import { type BoxTarget, boxTargetAt, removeBoxKeyOp } from './boxTarget';
import { shapeDefault } from './engineDefaults';
import { takesKey } from './engineSupport';
import { boxOf, isFlexItem } from './flexParticipants';
import { display } from './itemView';
import type { ContainerLayout } from './layoutModel';
import { applyPanelOp } from './model';
import { NoEffectValues } from './NoEffectValues';
import { noEffectKeys } from './noEffectValues';
import { StepperField } from './StepperField';
import { keyEditOp } from './schema/keyEdit';

export type SpanKey = 'columnSpan' | 'rowSpan';

const SPAN_LABELS = {
  columnSpan: 'panel.layout.span.columns',
  rowSpan: 'panel.layout.span.rows',
} as const;

const SPAN_KEYS: readonly SpanKey[] = ['columnSpan', 'rowSpan'];

/** The cells an unset span covers. */
function defaultSpan(key: SpanKey): number {
  return Number(shapeDefault('OptBox', key));
}

/** A span commit: the typed count clamped to `max` first, then the default
 * removes the key (when present) and anything else authors it; `null` when
 * nothing would change (the value is already there, or the default with no key)
 * or the text is not a whole number of at least 1. `''` means the default. */
export function spanOp(
  box: BoxTarget,
  key: SpanKey,
  raw: string,
  max: number,
  /** The authored value (`undefined` = no key). */
  current: unknown,
): Op | null {
  const present = current !== undefined;
  const text = raw.trim();
  const n = text === '' ? defaultSpan(key) : Number(text);
  const { minimum = 1 } = keyBounds('OptBox', key);
  if (!Number.isInteger(n) || n < minimum) {
    return null;
  }
  const value = Math.min(max, n);
  if (value === defaultSpan(key)) {
    return present ? removeBoxKeyOp(box, key) : null;
  }
  return value === current ? null : keyEditOp(box, { keys: [key], value });
}

/** The cells the ▲▼ start from: the authored count, or the default an unset key
 * means. */
function shownSpan(key: SpanKey, current: unknown): number {
  const value = display(current);
  return value === '' ? defaultSpan(key) : Number(value);
}

/** Whether the ▲▼ can act: the span shown is a whole number of cells. */
export function spanSteppable(key: SpanKey, current: unknown): boolean {
  return Number.isInteger(shownSpan(key, current));
}

/** One ▲▼ click on a span, never below one cell. */
export function spanStepOp(
  box: BoxTarget,
  key: SpanKey,
  dir: number,
  max: number,
  /** The authored value (`undefined` = no key). */
  current: unknown,
): Op | null {
  return spanOp(box, key, String(Math.max(1, shownSpan(key, current) + dir)), max, current);
}

/** The span fields where they apply: a child the grid lays out, in a grid
 * parent, against an engine that reads spans. Against another, a span that is set is
 * shown to be removed. */
export function GridSpanSection({
  controller,
  path,
  parent,
  capabilities,
  fallbackFocus,
}: {
  readonly controller: EditorController;
  /** The grid CHILD's path. */
  readonly path: string;
  /** The direct parent container's layout. */
  readonly parent: ContainerLayout;
  readonly capabilities: readonly string[] | undefined;
  /** What takes the focus when the last span without a field goes. */
  readonly fallbackFocus?: () => HTMLElement | null | undefined;
}) {
  const { t } = useI18n();
  const node = readRecord(controller.read, path);
  if (parent.mode !== 'grid' || !isFlexItem(node)) {
    return null;
  }
  const own = boxOf(node);
  const box = boxTargetAt(controller.read, path);
  const taken = SPAN_KEYS.filter((key) => takesKey(box, key, capabilities));
  const untaken = noEffectKeys(
    t,
    controller.read,
    box,
    SPAN_KEYS.filter((key) => !taken.includes(key)),
  );
  if (taken.length === 0 && untaken.length === 0) {
    return null;
  }
  const field = (key: SpanKey) => {
    const current = own[key];
    const { maximum = Number.POSITIVE_INFINITY } = keyBounds('OptBox', key);
    const max = key === 'columnSpan' ? Math.min(parent.columns ?? 1, maximum) : maximum;
    const dispatch = (op: Op | null) => applyPanelOp(controller, op);
    return (
      <StepperField
        key={key}
        label={t(SPAN_LABELS[key])}
        value={display(current)}
        placeholder={String(defaultSpan(key))}
        canStep={spanSteppable(key, current)}
        onCommit={(raw) => dispatch(spanOp(box, key, raw, max, current))}
        onStep={(dir) => dispatch(spanStepOp(box, key, dir, max, current))}
      />
    );
  };
  return (
    <section className="mt-3">
      <h3 className={SECTION_TITLE}>{t('panel.layout.span')}</h3>
      <div className="grid grid-cols-2 gap-2">{taken.map(field)}</div>
      <NoEffectValues controller={controller} values={untaken} fallbackFocus={fallbackFocus} />
    </section>
  );
}
