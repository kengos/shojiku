// Pure model for the `line` item's own stroke shape. A line keeps
// `width`/`color`/`opacity`/`style` under its own `style:` map (it is the one
// shape off the unified `Style`), so the map-aware border model cannot read or
// write it — but the write rules are the same: author only the property that
// actually changed, and drop a key rather than authoring the engine's default.

import { lineStyleInitial, type Op, type ReadFn } from '@shojiku/designer-core';
import { readRecord, record } from '../wire/record';
import { capped, lineWidthBounds } from './engineBounds';

/** A line's stroke, as the panel edits it. `color: ''` = the engine default
 * (black); `style` is always concrete (the engine's default when unauthored) so the select
 * shows the effective choice rather than an unlabelled empty option. */
export interface LineStyleView {
  /** The authored width as text (`''` = unset, which draws at 1pt). */
  readonly width: string;
  readonly color: string;
  readonly style: string;
}

/** A finite non-negative number as its authored text; anything else (hostile
 * in-memory values, strings, maps) reads as unset. */
function widthText(raw: unknown): string {
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? String(raw) : '';
}

/** The stroke pattern the engine draws when none is authored. */
function defaultStyle(): string {
  return String(lineStyleInitial('style'));
}

/** A keyword the engine accepts, else the default — an unknown in-memory value
 * must not put a keyword in the picker that the engine would reject. */
function styleValue(raw: unknown, known: readonly string[]): string {
  return known.find((value) => value === raw) ?? defaultStyle();
}

/** Read the line's stroke at `path`. `known` is the keyword set the picker
 * offers (passed in so this module needs no import cycle back to the border
 * model's constant). A path that holds no map, or a read that throws, reads as
 * an unstyled line. */
export function readLineStyle(read: ReadFn, path: string, known: readonly string[]): LineStyleView {
  const style = record(readRecord(read, path)?.style) ?? {};
  return {
    width: widthText(style.width),
    color: typeof style.color === 'string' ? style.color : '',
    style: styleValue(style.style, known),
  };
}

/** One property's desired next value; the others stay untouched. */
export interface LineStyleEdit {
  readonly width?: string;
  readonly color?: string;
  readonly style?: string;
}

/** A scalar write, or a removal when the value is the engine's own default —
 * authoring the default pattern or an empty colour would put a value in the file the user
 * never chose. */
function scalarOp(path: string, key: string, value: string | number | null): Op {
  const keys = ['style', key];
  return value === null ? { op: 'removeKey', path, keys } : { op: 'setScalar', path, keys, value };
}

/** The ops for one edit, or `[]` when nothing changed. */
export function lineStyleOps(path: string, view: LineStyleView, edit: LineStyleEdit): Op[] {
  if (edit.style !== undefined && edit.style !== view.style) {
    return [scalarOp(path, 'style', edit.style === defaultStyle() ? null : edit.style)];
  }
  if (edit.color !== undefined && edit.color !== view.color) {
    return [scalarOp(path, 'color', edit.color === '' ? null : edit.color)];
  }
  if (edit.width !== undefined) {
    const text = edit.width.trim();
    if (text === view.width) {
      return [];
    }
    if (text === '') {
      return [scalarOp(path, 'width', null)];
    }
    const value = Number(text);
    // A non-numeric or negative entry is refused outright: the engine takes a
    // bare pt number here (no unit strings), so there is nothing to preserve.
    // An over-cap entry is clamped rather than refused, exactly as the border
    // pen clamps — the engine would only warn (`invalid_line_width`) and draw
    // at 1pt, so a hostile pen must not be able to author the value at all.
    return Number.isFinite(value) && value >= 0
      ? [scalarOp(path, 'width', capped(value, lineWidthBounds()))]
      : [];
  }
  return [];
}
