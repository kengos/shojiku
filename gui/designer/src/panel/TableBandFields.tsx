// The controls one styled BAND of a table carries, in Google's format-toolbar
// order: font family, size, bold, italic, text colour, background, horizontal
// alignment and — where the engine honours it — vertical alignment. Rendered
// over five different key paths: the header row, the body rows, one column's
// cells (`ColumnForm`), one row-condition rule, and one header group — because
// they are the same `Style` properties in each case; only the path the caller
// writes to differs. The table's own 「文字」 section renders it too, without the
// background (a table fill is never painted).
//
// Every control shows its CASCADE-EFFECTIVE state, the format toolbar's
// semantics rather than the item's bare own keys: a column whose row band is
// bold shows a checked box, because that is what the page does. It follows that
// the ops must be cascade-aware too (`toolbar/wire`) — a control that renders an
// inherited value and then authors a raw set/clear either does nothing when
// clicked or makes the value jump.
//
// Under a control, one line says which place in the document made a value the
// band does not set itself, and describes the control (`BandField`). A value the
// engine starts at has no such place, so nothing is said of it: the control shows
// it, the header band's `#ededed` fill included.
//
// Vertical alignment is offered only where the HOST says it reaches the page. A
// cell falls back through the table's own layers for it where the engine does,
// so a column over a `top` body band shows `top`, and re-picking `middle` there
// authors `middle` instead of removing a key that was never set.
//
// A column's one control shows what the first part the catalog lists reads. In a
// column of text that is its body cells; its label, while the column sets
// nothing, follows the header row, and the `?` beside the control says so where
// that is another value. An authored column value reaches both.

import type { Op } from '@shojiku/designer-core';
import { useI18n } from '../i18n/context';
import type { CascadeContext } from '../toolbar/cascade';
import { type EffectiveValue, effectiveValueIn, partsBelow } from '../toolbar/effective';
import { BOLD_VALUE, ITALIC_VALUE } from '../toolbar/model';
import { alignWire, comboWire, shownAlign, toggleWire } from '../toolbar/wire';
import { BandTypeFields } from './BandTypeFields';
import { AlignSegment, BandField, BandLabel, BandToggle, VAlignSegment } from './bandFieldParts';
import { bandFill } from './bandInk';
import { surfaceDefault } from './engineDefaults';
import { hasCapability } from './itemPanelProps';
import { unreadColor } from './PanelColorRow';
import { SwatchRow } from './ruleInputs';
import { helpFor } from './schema/styleWords';

/** The capability an engine declares when a table honours an authored
 * `verticalAlign` on `header.style`, on a header group, and on a column for its
 * own LABEL cell (its body cells read it too) — the gate on those three hosts'
 * control. Against an older engine it is withheld rather than offered on a
 * guess. */
export const TABLE_VALIGN_CAPABILITY = 'table.header.style.verticalAlign';

/** The capability an engine declares when a body cell falls back to a matching
 * rule, the body band and the table for its `verticalAlign` (and a label and a
 * header group to the table): the gate on the control for the body band, a rule
 * and the table's own 「文字」 section. An older engine centres a body cell unless
 * its column says otherwise, so there those three controls would change
 * nothing. */
export const TABLE_BODY_VALIGN_CAPABILITY = 'table.style.verticalAlign';

/** Whether a header band, a column or a header group takes a vertical alignment. */
export function headerValignOffered(capabilities: readonly string[] | undefined): boolean {
  return hasCapability(capabilities, TABLE_VALIGN_CAPABILITY);
}

/** Whether the body band, a rule or the table itself takes one. */
export function bodyValignOffered(capabilities: readonly string[] | undefined): boolean {
  return hasCapability(capabilities, TABLE_BODY_VALIGN_CAPABILITY);
}

/** What the band's HOST decides about the control set — one bundle, so every
 * caller states the same three facts about where it sits. */
export interface BandFieldsHost {
  /** The host's font families, offered as the family field's suggestions. */
  readonly fontFamilies: readonly string[];
  /** Whether this host's vertical alignment reaches the page
   * (`headerValignOffered` / `bodyValignOffered`). */
  readonly verticalAlign: boolean;
  /** Whether the background control belongs here — false for the table's own
   * style, which the engine never paints. */
  readonly fill: boolean;
  /** Whether the type controls (family, size, bold, italic, colour) belong
   * here — false for a QR-code or image column, whose cells carry no text.
   * Absent = shown. Hidden controls leave any authored value in the file. */
  readonly typography?: boolean;
}

export interface TableBandFieldsProps {
  /** The context of the style the fields edit (`toolbar/cascade`). */
  readonly ctx: CascadeContext;
  /** The op target path — the TABLE's for a band, the COLUMN's, the RULE
   * entry's or the GROUP's for those. */
  readonly path: string;
  /** The key prefix under `path` this band owns: `['header', 'style']`,
   * `['row', 'style']`, or `['style']` for a column, a rule, a group and the
   * table itself. */
  readonly keys: readonly string[];
  readonly host: BandFieldsHost;
  readonly onOp: (op: Op | null) => void;
}

export function TableBandFields({ ctx, path, keys, host, onOp }: TableBandFieldsProps) {
  const { t } = useI18n();
  const at = (property: string) => [...keys, property];
  const align = effectiveValueIn(ctx, 'textAlign');
  const valign = effectiveValueIn(ctx, 'verticalAlign');
  const middle = surfaceDefault(ctx.surface, 'verticalAlign');
  const background = bandFill(ctx);
  const color = effectiveValueIn(ctx, 'color');
  const help = (key: string, { own }: EffectiveValue) =>
    helpFor(t, key, own, partsBelow(ctx, key), surfaceDefault(ctx.surface, key));
  const typography = host.typography !== false;
  return (
    <>
      {typography ? (
        <>
          <BandTypeFields
            ctx={ctx}
            path={path}
            keys={keys}
            fontFamilies={host.fontFamilies}
            onOp={onOp}
          />
          <BandToggle
            ctx={ctx}
            property="fontWeight"
            onValue={BOLD_VALUE}
            label={t('panel.field.bold')}
            onToggle={(eff, on) => onOp(toggleWire(path, at('fontWeight'), eff, BOLD_VALUE, on))}
          />
          <BandToggle
            ctx={ctx}
            property="fontStyle"
            onValue={ITALIC_VALUE}
            label={t('panel.field.italic')}
            onToggle={(eff, on) => onOp(toggleWire(path, at('fontStyle'), eff, ITALIC_VALUE, on))}
          />
          <BandField effective={color} unread={unreadColor(color.value)}>
            {(describedBy) => (
              <SwatchRow
                label={t('panel.field.color')}
                describedBy={describedBy}
                value={color.value}
                onCommit={(value) => onOp(comboWire(path, at('color'), color, value, false))}
              />
            )}
          </BandField>
        </>
      ) : null}
      {host.fill ? (
        <BandField effective={background} unread={unreadColor(background.value)}>
          {(describedBy) => (
            <SwatchRow
              label={t('panel.field.backgroundColor')}
              describedBy={describedBy}
              value={background.value}
              onCommit={(value) =>
                onOp(comboWire(path, at('backgroundColor'), background, value, false))
              }
            />
          )}
        </BandField>
      ) : null}
      <BandField effective={align}>
        {(describedBy) => (
          <div className="mt-2 mb-2">
            <BandLabel label={t('panel.field.textAlign')} help={help('textAlign', align)} />
            <AlignSegment
              value={shownAlign(align)}
              describedBy={describedBy}
              onChange={(value) => onOp(alignWire(path, at('textAlign'), align, value))}
            />
          </div>
        )}
      </BandField>
      {host.verticalAlign ? (
        <BandField effective={valign}>
          {(describedBy) => (
            <div className="mb-2">
              <BandLabel
                label={t('panel.field.verticalAlign')}
                help={help('verticalAlign', valign)}
              />
              <VAlignSegment
                value={shownAlign(valign, middle)}
                describedBy={describedBy}
                onChange={(value) =>
                  onOp(alignWire(path, at('verticalAlign'), valign, value, middle))
                }
              />
            </div>
          )}
        </BandField>
      ) : null}
    </>
  );
}
