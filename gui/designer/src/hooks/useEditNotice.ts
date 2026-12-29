// Why the last edit did not happen, for the edits whose own surface has no room
// to say so. A refusal that changes nothing on the page has to SAY so — or the
// key press reads as broken. Two kinds report here:
//
// - a copy (⌘D, a saved-block insert) whose ids cannot all be renamed
//   (`ids/copyIds` › `CopyRefusal`), through `refuseCopy`;
// - ANY edit the document refuses because of a YAML alias (`aliased`): heard
//   from the editor, so no surface that edits has to report it. Only an edit
//   that is tried on a copy of the document first, and so never sent (every edit
//   of the definitions is), has to: through `refuseAliased`.
//
// The notice is a catalog key, and it clears on the next committed edit (the
// user has moved on).

import { useCallback, useEffect, useState } from 'react';
import { EDIT_REFUSAL_KEY } from '../editor/editRefusal';
import type { DocumentEditor } from '../editor/useEditor';
import type { CopyRefusal } from '../ids/copyIds';

export interface EditNotice {
  /** The catalog key to show, or `null`. */
  readonly editNotice: string | null;
  readonly refuseCopy: (reason: CopyRefusal) => void;
  readonly refuseAliased: () => void;
}

export function useEditNotice({
  subscribe,
  subscribeRefused,
}: Pick<DocumentEditor<unknown, unknown>, 'subscribe' | 'subscribeRefused'>): EditNotice {
  const [editNotice, setEditNotice] = useState<string | null>(null);
  useEffect(() => subscribe(() => setEditNotice(null)), [subscribe]);
  const refuseAliased = useCallback(() => setEditNotice(EDIT_REFUSAL_KEY.aliased), []);
  useEffect(
    () =>
      subscribeRefused((error) => {
        if (error.code === 'aliased') {
          refuseAliased();
        }
      }),
    [subscribeRefused, refuseAliased],
  );
  const refuseCopy = useCallback(
    (reason: CopyRefusal) => setEditNotice(`copy.notice.${reason}`),
    [],
  );
  return { editNotice, refuseCopy, refuseAliased };
}
