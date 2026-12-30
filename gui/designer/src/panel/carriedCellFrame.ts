// The frame a column's NEW `cell:` gets when its bound display moves inside it,
// so the page looks the same right after the switch. A text / QR code / image
// cell sits inside the table's `cellPadding` and takes the cell's vertical
// alignment; a `cell:` sub-template gets neither (its items are placed from the
// cell's own corner — `cell_container` is handed no padding, and
// `verticalAlign` does not inherit). So the carried frame states both itself:
// `box.padding` = the table's `cellPadding` (the engine's own when unset), and
// `box.justifyContent` along the frame's default column direction = the
// column's effective vertical alignment (top → the default start, middle →
// center, bottom → end), resolved through the same table layers the engine's
// `cell_valign` walks. A per-row conditional rule's alignment is data-dependent
// and cannot be carried into one frame.

import type { ReadFn, SnippetValue } from '@shojiku/designer-core';
import { cascadeFor } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { isRecord } from '../wire/record';
import { columnPathInfo } from './columnsModel';
import { styleTarget } from './schema/styleTarget';
import { defaultCellPadding } from './tableSettingsModel';

function own(value: unknown, key: string): unknown {
  return isRecord(value) && Object.hasOwn(value, key) ? value[key] : undefined;
}

/** The authored `cellPadding` when it is a usable length, else the default. */
function paddingOf(table: unknown): string | number {
  const raw = own(table, 'cellPadding');
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return raw;
  }
  return typeof raw === 'string' && raw.trim() !== '' ? raw : defaultCellPadding();
}

/** How the cells of the column align their content, in the words of a text cell
 * whatever the column holds: the question is about the cell, and only a column of
 * text says where a cell of the body looks for the answer. */
function cellValign(read: ReadFn, columnPath: string): string {
  const target = styleTarget(read, columnPath);
  const text = { kind: 'columnStyle', content: 'text' } as const;
  const ctx = cascadeFor(read, target === null ? null : { ...target, surface: text });
  return effectiveValueIn(ctx, 'verticalAlign').value;
}

/** The `box` for the cell a switch into free layout creates at `columnPath`. */
export function carriedCellFrame(
  read: ReadFn,
  columnPath: string,
): Readonly<Record<string, SnippetValue>> {
  const info = columnPathInfo(columnPath);
  const padding = paddingOf(info === null ? undefined : read(info.tablePath));
  const valign = info === null ? '' : cellValign(read, columnPath);
  if (valign === 'top') {
    return { padding };
  }
  return { padding, justifyContent: valign === 'bottom' ? 'end' : 'center' };
}
