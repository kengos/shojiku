// The rows of a table's settings, driven through PropertyPanel over a REAL
// editor: what each shows, the bytes an edit leaves, and what a value the row
// cannot edit looks like.

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { flowDocument, ITEM } from '../testkit/entryTable/entry';
import { PropertyPanel } from './PropertyPanel';

interface PanelProps {
  readonly text: string;
  readonly path?: string;
  readonly capabilities?: readonly string[];
}

function Panel({ text, path = ITEM, capabilities }: PanelProps) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path={path} capabilities={capabilities} />
      <button type="button" onClick={editor.undo}>
        undo
      </button>
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

/** A document of one table, with `rest` written after its columns. */
const table = (rest = '') =>
  flowDocument(`{ type: table, data: { key: rows }, columns: [ { label: A } ]${rest} }`);

const doc = () => screen.getByTestId('doc').textContent;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('the minimum height of a table whose rows are fixed', () => {
  const NOTE =
    'Fixed rows do not use this. A header row whose height is auto is still at least this high.';
  const rows = (row: string, path?: string) => {
    render(<Panel text={table(`, row: ${row}`)} path={path} />);
    press('Rows and cells');
  };
  const fixed = () => fireEvent.click(screen.getByRole('radio', { name: 'Fixed' }));
  const minimum = () => screen.getByRole('group', { name: 'Minimum height' });

  it('stays when the rows are fixed, and is shown with a button that removes it', () => {
    rows('{ minHeight: 40 }');
    fixed();
    expect(doc()).toBe(table(', row: { minHeight: 40, height: 40 }'));
    expect(minimum().textContent).toBe('40');
    expect(screen.getByText(NOTE)).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Minimum height' })).toBeNull();
    press('Clear Minimum height');
    expect(doc()).toBe(table(', row: { height: 40 }'));
    expect(screen.queryByText('Minimum height')).toBeNull();
    // The next field takes the focus, not the page.
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Header row height' }));
    press('undo');
    press('undo');
    expect(doc()).toBe(table(', row: { minHeight: 40 }'));
  });

  it('can be edited again once the rows are auto', () => {
    rows('{ minHeight: 40, height: 20 }');
    fireEvent.click(screen.getByRole('radio', { name: 'Auto' }));
    expect(doc()).toBe(table(', row: { minHeight: 40 }'));
    const field = screen.getByRole('textbox', { name: 'Minimum height' }) as HTMLInputElement;
    expect(field.value).toBe('40');
    expect(screen.queryByText(NOTE)).toBeNull();
  });

  it('is edited, and becomes the fixed height, where the height is written as `~`', () => {
    rows('{ height: ~, minHeight: 40 }');
    expect((screen.getByRole('radio', { name: 'Auto' }) as HTMLInputElement).checked).toBe(true);
    const field = screen.getByRole('textbox', { name: 'Minimum height' }) as HTMLInputElement;
    expect(field.value).toBe('40');
    fixed();
    expect(doc()).toBe(table(', row: { height: 40, minHeight: 40 }'));
    press('undo');
    expect(doc()).toBe(table(', row: { height: ~, minHeight: 40 }'));
  });

  it('is shown under the fixed height, and says so where it cannot be read', () => {
    rows('{ minHeight: [ 40 ], height: 20 }');
    expect(minimum().textContent).toBe(
      "This setting has a value that can't be shown or changed here.",
    );
    const height = screen.getByRole('textbox', { name: 'Row height' });
    const header = screen.getByRole('textbox', { name: 'Header row height' });
    expect(height.compareDocumentPosition(minimum())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(minimum().compareDocumentPosition(header)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it.each(['{ height: 20 }', '{ height: 20, minHeight: ~ }'])('has no row in %s', (row) => {
    rows(row);
    expect(screen.queryByText('Minimum height')).toBeNull();
  });
});
