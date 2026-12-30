// The table's height fields over a real editor, where the map they write under is
// a key whose value is null: the first height makes the map, and the comment there
// stays.

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { ITEM } from '../testkit/entryTable/entry';
import { PropertyPanel } from './PropertyPanel';

function Panel({ text }: { readonly text: string }) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path={ITEM} />
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

/** A table carrying the given lines. */
const table = (...lines: string[]) =>
  [
    'sections:',
    '  body:',
    '    type: flow',
    '    items:',
    '      - type: table',
    '        data: { key: rows }',
    ...lines.map((line) => `        ${line}`),
    '        columns:',
    '          - label: a',
    '',
  ].join('\n');

describe('a height typed where its map is null', () => {
  it.each([
    ['Header row height', 'header', 'height'],
    ['Minimum height', 'row', 'minHeight'],
  ])('is written, and the comment stays: %s', (field, map, key) => {
    render(<Panel text={table(`${map}: ~ # keep me`)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Rows and cells' }));
    const input = screen.getByRole('textbox', { name: field });
    fireEvent.change(input, { target: { value: '30' } });
    fireEvent.blur(input);
    expect(screen.getByTestId('doc').textContent).toBe(
      table(`${map}:`, '  # keep me', `  ${key}: 30`),
    );
  });
});
