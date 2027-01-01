// The document-settings half of `defaults:`: the locale and currency the
// document declares, and the keys the engine has added to `defaults:` since, as rows
// of the key catalog (`KeyRows`). An engine without a key is offered none, and what
// the document sets of it is shown to be removed, without the lines below.
//
// Each pick carries a what-this-DOES line, and every value in it is the
// ENGINE's own rendered output, arriving as `facts`. Nothing here formats: a
// sample this file composed could drift from what the page prints, which is
// exactly what a hand-written table of per-locale samples used to risk.
// `facts === null` — no engine answer yet, an engine without the
// `locale.facts` query, a tag the engine cannot resolve, or a pack this host
// does not ship — means the lines are simply not shown; nothing is guessed.
// That holds without exception, because the tag goes to the engine EXACTLY as
// the document authored it. The Designer used to substitute a regional
// English (`en-GB` → `en-US`) before asking, which made the panel explain a
// document no host can render; the picker no longer offers a tag the engine
// cannot resolve, and nothing rewrites what it does offer.
//
// The engine does widen a BARE language of its own accord (`ja` → `ja-JP`,
// its only aliasing), and a document may carry any string. So when the pack
// that answered is not the tag on screen, the panel says which pack it was
// rather than letting the reader assume.
//
// The preview does NOT follow `defaults.locale`: the WASM host sets the engine
// locale explicitly at preset-open, so the key is only the CLI/MCP render
// fallback — the `?` of its row says so, rather than implying a live effect the GUI
// cannot deliver in v1. That is also why the facts are asked for by TAG rather
// than read off the session: the two are routinely different locales.

import { useRef } from 'react';
import type { EditorController } from '../editor/useEditor';
import type { LocaleFacts } from '../engine/types';
import { useI18n } from '../i18n/context';
import { ENGINE_ONLY_LOCALES, LOCALES } from '../i18n/locales';
import { CURRENCY_SUGGESTIONS, readDefaultsView } from './defaultsModel';
import { takesKey } from './engineSupport';
import { rootMapTarget } from './rootTargets';
import { KeyRows } from './schema/KeyRows';
import { isWritable } from './schema/keyRowList';
import { firstControl } from './schema/rowFocus';

/** What the `defaults.locale` picker offers: every locale the ENGINE can
 * resolve, which is what this key is for — it is the render fallback the CLI
 * and MCP hosts read, not a chrome setting.
 *
 * So it lists the chrome registry's `engineLocale` values (deduped: five
 * regional Englishes collapse onto `en-US`) plus the engine locales with no
 * chrome catalog at all (`th-TH` ships a pack but no Thai UI). It does NOT
 * list the chrome TAGS: offering `en-GB` authored a document the engine
 * refuses outright (`canonical_id` widens a bare language only, and no
 * `en-gb.yml` ships), while this panel explained it through the `en-US` pack
 * as though it were fine. Free entry still preserves
 * such a value if a document already carries one — the list narrowed, the
 * wire did not. */
const LOCALE_TAGS: readonly string[] = [
  ...new Set(LOCALES.map((locale) => locale.engineLocale)),
  ...ENGINE_ONLY_LOCALES,
];

const REFS = { locale: LOCALE_TAGS, currency: CURRENCY_SUGGESTIONS };

export interface DefaultsLocaleFieldsProps {
  readonly controller: EditorController;
  /** The engine's `capabilities()`; without it every key is offered. */
  readonly capabilities?: readonly string[];
  /** The engine's answer for the picked locale, or `null` to claim nothing. */
  readonly facts: LocaleFacts | null;
}

export function DefaultsLocaleFields({
  controller,
  capabilities,
  facts,
}: DefaultsLocaleFieldsProps) {
  const { t } = useI18n();
  const root = useRef<HTMLDivElement>(null);
  const target = rootMapTarget('defaults', 'TemplateDefaults');
  const rows = {
    controller,
    capabilities,
    target,
    refs: REFS,
    // Asked after a click on a row, so the form is mounted. An engine that takes none of
    // the keys leaves no field after the last ×, and the form itself is next.
    fallbackFocus: () => firstControl(root.current as HTMLElement) ?? root.current,
  };
  const writable = isWritable(controller.read, target);
  const taken = (key: string) => writable && takesKey(target, key, capabilities);

  return (
    <div ref={root} tabIndex={-1}>
      <KeyRows {...rows} section="locale" />
      {taken('locale') ? (
        <LocaleLine facts={facts} locale={readDefaultsView(controller.read('defaults')).locale} />
      ) : null}
      <KeyRows {...rows} section="currency" />
      {taken('currency') ? (
        <p className="mt-1 mb-2 text-sm text-muted">
          {facts === null
            ? t('defaults.currencyHint')
            : t('defaults.currencyFacts', { amount: facts.amount })}
        </p>
      ) : null}
      <KeyRows {...rows} />
    </div>
  );
}

/** What the locale does. It NAMES the default currency code, so a pack that declares
 * none (reported as an empty code — the engine invents nothing) has no such sentence
 * to offer; the line of the currency needs only the amount, and stays. */
function LocaleLine({
  facts,
  locale,
}: {
  readonly facts: LocaleFacts | null;
  readonly locale: string;
}) {
  const { t } = useI18n();
  if (facts === null || facts.currencyDefault === '') {
    return null;
  }
  const { id, date, number, currencyDefault: currency } = facts;
  return (
    <p className="mt-1 mb-2 text-sm text-muted">
      {t('defaults.localeFacts', { date, number, currency })}
      {id === locale ? null : ` ${t('defaults.localePack', { pack: id })}`}
    </p>
  );
}
