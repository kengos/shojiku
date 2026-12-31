// Ruby (furigana) on the CONTENT tab of a `text` item: the readings
// (`ruby: [{ base, text }]`) and their size (`rubySize`). A SIBLING of the
// content section, not a part of it, for the `LinkField` reason: that section
// returns the spans editor early, and ruby applies to a spans text as well —
// plain or spans, horizontal or vertical, typed or bound (the engine matches the
// DRAWN text, so a bound item's base is matched against its value).
//
// Two gates, like `LinkField`: the TYPE (`TextItem` is the only struct with
// `ruby`, and every other item struct is `deny_unknown_fields`; `char_grid` has
// a `rubySize` of its own, shown with its grid) and the CAPABILITY (an
// older engine rejects `ruby` at parse; only a size that is set shows there, so
// that it can be removed). The entry rows are `RubyRows`, over the model
// `rubyModel.ts`; the size is a row of the key catalog.
//
// The engine never grows a line for its readings, its default line height
// leaves them little room, and the first line's readings stick out of the box
// (`apply_horizontal_ruby` puts a reading's bottom at its line's top), so the
// section says both in a fixed sentence rather than guessing from the effective
// line height when they collide.

import type { Op } from '@shojiku/designer-core';
import { useRef, useState } from 'react';
import { useI18n } from '../i18n/context';
import { BTN_SM } from '../ui/chrome';
import type { ItemPanelProps } from './itemPanelProps';
import { hasCapability } from './itemPanelProps';
import { applyPanelOp } from './model';
import { HelpfulHeading } from './panelHelpers';
import { RubyRows } from './RubyRows';
import { clearRubyOp, maxRubyChars, RUBY_CAPABILITY, readRuby } from './rubyModel';
import { KeyRows } from './schema/KeyRows';

/** The row of the size, from the key catalog: a field, or the value alone, to be
 * removed, in an engine without ruby. */
function RubySize({ controller, path, capabilities }: ItemPanelProps) {
  const block = useRef<HTMLDivElement>(null);
  // Only the row that can be removed goes away with its value, and then nothing of
  // this section is left: the first field of the tab takes the focus.
  const firstField = () =>
    (block.current as HTMLDivElement).parentElement?.querySelector<HTMLElement>('input, select');
  return (
    <div ref={block} className="mt-3">
      <KeyRows
        target={{ surface: { kind: 'item', type: 'text' }, path, base: [] }}
        section="ruby"
        controller={controller}
        capabilities={capabilities}
        fallbackFocus={firstField}
      />
    </div>
  );
}

export function RubySection(props: ItemPanelProps) {
  const { t } = useI18n();
  const { controller, path, view: item, capabilities } = props;
  const [tooLong, setTooLong] = useState(false);
  if (item.type !== 'text') {
    return null;
  }
  if (!hasCapability(capabilities, RUBY_CAPABILITY)) {
    return <RubySize {...props} />;
  }
  const view = readRuby(controller.read, path);
  const dispatch = (op: Op | null) => applyPanelOp(controller, op);
  return (
    <section className="mt-4">
      <HelpfulHeading
        title={t('panel.ruby.title')}
        topic="ruby"
        onOpenGlossary={props.onOpenGlossary}
      />
      <p className="mb-2 text-sm text-muted">
        {
          // Names the two fields by THEIR label keys, never a retyped copy.
          t('panel.ruby.spacing', {
            lineHeight: t('panel.field.lineHeight'),
            padding: t('panel.edge.padding'),
          })
        }
      </p>
      {view.state === 'unreadable' ? (
        <div className="mb-2 flex items-center gap-2">
          <span className="text-sm text-muted italic">{t('panel.ruby.unreadableList')}</span>
          <button type="button" className={BTN_SM} onClick={() => dispatch(clearRubyOp(path))}>
            {t('panel.ruby.clear')}
          </button>
        </div>
      ) : (
        <RubyRows ctx={{ path, view, dispatch, onTooLong: setTooLong }} />
      )}
      {tooLong ? (
        <output className="mt-1 block rounded-md bg-error-bg px-2 py-0.5 text-sm text-error-text">
          {t('panel.ruby.tooLong', { max: maxRubyChars() })}
        </output>
      ) : null}
      <RubySize {...props} />
    </section>
  );
}
