// Pure form model for the document-defaults surface: it reads the display view
// out of the materialized `defaults:` map (`Editor.read('defaults')`) and builds
// the root-addressed named ops each control dispatches. Framework-free so the
// extraction + op construction are exhaustively unit-testable; the component
// stays thin over it. Every edit is a root-addressed `designer-core` op (AI
// parity — the panel never mutates the document), reusing the shared leaf
// builders with an omitted `path` (the document root).

import { type Op, styleKeyFacts } from '@shojiku/designer-core';
import { record } from '../wire/record';
import { lengthOp, numberOp, plainTextOp } from './model';
import { STYLE_FIELDS, type StyleFieldSpec } from './styleFieldSpecs';

/** The `defaults.style` editable fields: the subset of `STYLE_FIELDS` the engine
 * inherits. A key that does not inherit (`backgroundColor`) is a dead control at
 * the cascade root, so the defaults editor omits it. */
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

/** The op for a `defaults.locale` edit (empty clears the key). */
export function localeOp(raw: string): Op {
  return plainTextOp(undefined, ['defaults', 'locale'], raw);
}

/** The op for a `defaults.currency` edit (empty clears the key). */
export function currencyOp(raw: string): Op {
  return plainTextOp(undefined, ['defaults', 'currency'], raw);
}

/** The op for one `defaults.style.<prop>` edit, dispatched by the field kind
 * (the panel's per-kind policy, reused): `number` may return `null` for a
 * non-finite value; the others always produce an op (empty clears). */
export function defaultStyleOp(spec: StyleFieldSpec, raw: string): Op | null {
  const keys = ['defaults', 'style', spec.key];
  if (spec.kind === 'number') {
    return numberOp(undefined, keys, raw);
  }
  if (spec.kind === 'length') {
    return lengthOp(undefined, keys, raw);
  }
  return plainTextOp(undefined, keys, raw);
}
