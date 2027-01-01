// What a rule of 「条件付きの書式」 adds, at a glance: one chip for each style key it sets
// and one for its named styles, so that the list reads without opening a rule.
//
// The opened rule shows something else: what the matching rows come to, a bold of the
// body rows included. So the strip says in words that it is of what the rule adds, and
// says it where that is nothing. That is a claim, so the chips are made from the rows of
// the rule's style (`saidParts`): every key with a value has one, with its effect on this
// engine or without.

import type { ReactNode } from 'react';
import { useI18n } from '../i18n/context';
import { chipPaint, isHexColor } from '../ui/chipContrast';
import { saidParts } from './closedSummary';
import { fieldLabel } from './schema/fieldLabel';
import { takesStyle } from './schema/styleRowList';
import type { StyleRows } from './schema/styleRows';
import { wholeStyleParts } from './styleSectionSummary';

/** The keys whose chip is a dot of the colour after the key's label: a code means
 * nothing to most readers. */
const DOTTED: readonly string[] = ['color', 'backgroundColor'];

/** What turns off a bold or an italic of the body rows, which the word for the value
 * alone would not say. */
const TURNED_OFF: ReadonlyMap<string | undefined, string> = new Map([
  ['fontWeight', 'panel.rowConditions.notBold'],
  ['fontStyle', 'panel.rowConditions.notItalic'],
]);

export function StyleChips({
  rows,
  styleNameCount,
}: {
  /** The rows of the rule's style. */
  readonly rows: StyleRows;
  readonly styleNameCount: number;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const { surface, values, context } = rows;
  const chips: ReactNode[] = saidParts(i18n, [rows], wholeStyleParts(i18n, rows)).map(
    ({ key, words }) => {
      const value = values[key];
      const off = value === 'normal' ? TURNED_OFF.get(key) : undefined;
      return DOTTED.includes(key) && typeof value === 'string' && isHexColor(value) ? (
        <Chip key={key} label={fieldLabel(t, context.shape, key)} swatch={value} />
      ) : (
        <Chip key={key} label={off === undefined ? words : t(off)} />
      );
    },
  );
  // The opened rule has them only where the engine takes a style there.
  if (styleNameCount > 0 && takesStyle(surface, context.capabilities)) {
    chips.push(
      <Chip
        key="styleNames"
        label={t('panel.rowConditions.addsStyleNames', { count: styleNameCount })}
      />,
    );
  }
  return (
    <div className="flex flex-wrap items-baseline gap-1 px-2 pb-1.5 text-muted text-xs">
      {chips.length === 0 ? (
        t('panel.rowConditions.addsNothing')
      ) : (
        <>
          {t('panel.rowConditions.adds')}
          {chips}
        </>
      )}
    </div>
  );
}

/** One chip. A text of the file can be of any length, so a long one is cut. */
function Chip({ label, swatch }: { readonly label: string; readonly swatch?: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-border px-2 py-px text-muted text-xs">
      {swatch === undefined ? null : (
        <span
          className="size-2.5 shrink-0 rounded-[3px] border border-border"
          // One call, like every other site that paints a document colour: the
          // value comes from a `conditionalStyles` entry in an untrusted template,
          // and a narrowing plus a separate ring lookup could disagree — painting a
          // named CSS colour the ring cannot classify would leave a dot with no
          // outline. A dot this small otherwise disappears into whichever scheme
          // matches it.
          style={chipPaint(swatch)}
        />
      )}
      <span className="truncate">{label}</span>
    </span>
  );
}
