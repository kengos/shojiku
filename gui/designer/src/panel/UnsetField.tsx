// A field with what there is to say about its unset value under it, and the
// control tied to that note as its description. The note is there only while the
// item has no value of its own. Which value is shown, and how, is the field's
// business; the layout of a catalog-driven row is `ui/PanelRow`'s.

import { type ReactNode, useId } from 'react';
import type { DefaultsSection } from '../hooks/useDocViews';
import { hasUnsetNote, hasVisibleNote, UnsetNote, type UnsetSaid } from './UnsetNote';

export interface UnsetFieldProps extends Pick<UnsetSaid, 'source' | 'notSet'> {
  /** The item's own value; `''` while the key is unset. */
  readonly own: string;
  /** The value, where the field draws it as its placeholder; `''` for none. */
  readonly placeholder?: string;
  /** The value as written, where the field cannot show it. */
  readonly unread?: string;
  /** Opens the part of the document settings that edits the source. Without it
   * the source is text only. */
  readonly onSource: ((section: DefaultsSection) => void) | undefined;
  /** The field, given the id of the note that describes it. */
  readonly children: (describedBy: string | undefined) => ReactNode;
}

export function UnsetField({
  own,
  placeholder = '',
  source,
  unread,
  notSet,
  onSource,
  children,
}: UnsetFieldProps) {
  const id = useId();
  const said: UnsetSaid = {
    placeholder: placeholder === '' ? undefined : placeholder,
    source,
    unread,
    notSet,
  };
  const noted = own === '' && hasUnsetNote(said);
  // A line one can see takes the place of the space under the field, and of the
  // one a segmented control (a `<fieldset>`) leaves under itself.
  const visible = noted && hasVisibleNote(said);
  // The field sits in the same elements with and without a note. Under others
  // React would draw it anew when its key is set, and the control would lose the
  // focus, or a click whose press set the key.
  return (
    <div>
      <div className={visible ? '[&>*]:mb-0 [&_fieldset]:mb-0' : undefined}>
        {children(noted ? id : undefined)}
      </div>
      {noted ? (
        <div id={id} className={visible ? 'mb-2' : undefined}>
          <UnsetNote said={said} onSource={onSource} />
        </div>
      ) : null}
    </div>
  );
}
