// What the document settings say of `defaults:`, read out of its materialized map
// (`Editor.read('defaults')`): the locale, the currency and the base text, for the
// lines, the summaries and the preview around the rows. The rows themselves read and
// write the map by the key catalog. Framework-free, so it is unit-tested as is.

import { styleKeyFacts } from '@shojiku/designer-core';
import { record } from '../wire/record';
import { STYLE_FIELDS, type StyleFieldSpec } from './styleFieldSpecs';

/** The subset of `STYLE_FIELDS` the engine hands down from `defaults.style` to the
 * items; a key that does not inherit (`backgroundColor`) means nothing there. */
export const INHERITED_STYLE_FIELDS: readonly StyleFieldSpec[] = STYLE_FIELDS.filter(
  (field) => styleKeyFacts(field.key)?.inherited === true,
);

/** The currency codes the pickers suggest — the document currency and a data
 * item's own: every code the shipped locale packs carry display data for (a
 * symbol and a name), so a suggested code never prints as a bare code with an
 * `unknown currency` warning. Free entry stays possible through the combo. JPY
 * first, then the packs' own order. Drift-pinned against every pack's
 * `currency:` table (`defaultsModel.test.ts`). */
export const CURRENCY_SUGGESTIONS: readonly string[] = [
  'JPY',
  'USD',
  'EUR',
  'GBP',
  'AUD',
  'CAD',
  'SGD',
  'PHP',
  'VND',
  'IDR',
  'MYR',
  'XOF',
  'PLN',
  'HUF',
  'TRY',
  'BRL',
  'MXN',
  'KES',
  'TWD',
  'CNY',
  'THB',
  'SAR',
  'AED',
  'JOD',
  'INR',
];

/** The document-defaults display view. `locale` / `currency` are the bare wire
 * strings (empty when unset); `style` holds one display value per inherited
 * field key. */
export interface DefaultsView {
  readonly locale: string;
  readonly currency: string;
  readonly style: Readonly<Record<string, string>>;
}

/** A scalar's display string: strings verbatim, numbers stringified, anything
 * else empty (the field reads as unset). */
function display(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number') {
    return String(value);
  }
  return '';
}

/** Read the defaults view from a materialized `defaults:` node. A missing key
 * (`undefined`) or a garbage non-map value both read as all-empty — the surface
 * shows blank fields, and a first edit auto-creates `defaults:`. */
export function readDefaultsView(raw: unknown): DefaultsView {
  const rec = record(raw);
  const style = record(rec?.style) ?? {};
  return {
    locale: display(rec?.locale),
    currency: display(rec?.currency),
    style: Object.fromEntries(INHERITED_STYLE_FIELDS.map((f) => [f.key, display(style[f.key])])),
  };
}
