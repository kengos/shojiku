// The rows of one object's keys: those of a section, and nothing for a section
// the object has none in.

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useEditor } from '../../editor/useEditor';
import { I18nProvider } from '../../i18n/context';
import { addCatalogKey, itemShape, restoreCatalog } from '../../testkit/catalogRelease';
import { flowDocument, ITEM } from '../../testkit/entryTable/entry';
import { KeyRows } from './KeyRows';

afterEach(restoreCatalog);

/** A key an engine release adds to an image, which the item below sets to a value
 * its row cannot show. */
const addShade = () => addCatalogKey(itemShape('image'), 'shade', { type: 'string' });

function Rows({ type, section }: { readonly type: string; readonly section?: string }) {
  const editor = useEditor(
    flowDocument(`{ type: ${type}, src: a.png, fit: cover, shade: [soft] }`),
  );
  return (
    <I18nProvider locale="en">
      <KeyRows
        target={{ surface: { kind: 'item', type }, path: ITEM, base: [] }}
        section={section}
        controller={editor}
        capabilities={undefined}
      />
    </I18nProvider>
  );
}

const names = () => screen.queryAllByRole('button').map((button) => button.textContent);

it('draws the rows of its section, and leaves them out of the further settings', () => {
  addShade();
  const { unmount } = render(<Rows type="image" section="content" />);
  expect(screen.getAllByRole('group')).toEqual([screen.getByRole('group', { name: 'Fit mode' })]);
  unmount();
  render(<Rows type="image" />);
  expect(names()).toEqual(['More settings (1 set)']);
});

it('says nothing under the rows of keys without a note', () => {
  addShade();
  const { container } = render(<Rows type="image" />);
  fireEvent.click(screen.getByRole('button', { name: /More settings/ }));
  expect(container.textContent).toBe(
    "More settingsshadeThis setting has a value that can't be shown or changed here.You can edit it in the template file (YAML).Clear shade",
  );
});

it('draws nothing for a section the object has no key in', () => {
  render(<Rows type="image" section="pages" />);
  expect(names()).toEqual([]);
  expect(screen.queryAllByRole('group')).toEqual([]);
});
