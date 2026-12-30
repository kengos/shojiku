// The body of the table's 「When the table crosses a page」 section, and the
// `pageMode` answer that decides whether the section exists at all.
//
// The page switches are offered only for a table DIRECTLY in the flow body —
// anywhere else (a container, an absolute body, a band) the engine draws the
// table as one bounded block and ignores them (`table_pagination_key_ignored`),
// so the panel says that instead, over the value of each one the document sets,
// which can only be removed.

import { useI18n } from '../i18n/context';
import { insertTargetOwner } from '../insert/flowPlacement';
import { seqPosition } from '../tree/reorder';
import { SectionKeyRows } from './SectionKeyRows';
import { sectionKeys } from './schema/keyPlaces';
import type { TableSettingsContext } from './TableSettingsSection';

/** Where the table at `path` sits: directly in the flow body (`flow`, where it
 * paginates), somewhere the engine draws it as one block (`bounded`), or `null`
 * when the panel cannot tell — a path that is no list entry, or a parent list
 * the read refuses (a hostile subtree). `insertTargetOwner` answers `container`
 * for that last case, which would make the note ASSERT a render fact the panel
 * never established, so it is asked only once the read has succeeded. */
export function pageMode(
  read: TableSettingsContext['controller']['read'],
  path: string,
): 'flow' | 'bounded' | null {
  const pos = seqPosition(path);
  if (pos === null) {
    return null;
  }
  try {
    read(pos.parent);
  } catch {
    return null;
  }
  return insertTargetOwner(read, pos.parent) === 'flow' ? 'flow' : 'bounded';
}

/** The 「When the table crosses a page」 section's body. The caller renders the
 * section only when `pageMode` answered, and passes that answer in. */
export function TablePageFields({
  context: { path, controller, capabilities },
  mode,
}: {
  readonly context: TableSettingsContext;
  readonly mode: 'flow' | 'bounded';
}) {
  const { t } = useI18n();
  return (
    <>
      {mode === 'bounded' ? (
        <p className="m-0 mb-2 text-sm text-muted">{t('panel.tableSettings.boundedNote')}</p>
      ) : null}
      <SectionKeyRows
        target={{ surface: { kind: 'item', type: 'table' }, path, base: [] }}
        section="pages"
        // A table drawn as one block reads none of the keys about pages.
        notOffered={mode === 'bounded' ? sectionKeys('Item.table').pages : undefined}
        controller={controller}
        capabilities={capabilities}
      />
    </>
  );
}
