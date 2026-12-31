// The form of a band: its name, its way in and its removal. Its settings are rows
// of the key catalog (`documentRows.test.tsx`).

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { EditorController } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { BandForm } from './BandForm';
import { CellPanel } from './CellPanel';

const PATH = 'sections.footer';

function makeController(node: unknown): EditorController {
  return {
    text: '',
    revision: 0,
    selection: null,
    canUndo: false,
    canRedo: false,
    apply: vi.fn(() => ({ ok: true as const })),
    applyAll: vi.fn(() => ({ ok: true as const })),
    read: (path: string) => (path === PATH || path === 'sections.header' ? node : undefined),
    undo: vi.fn(),
    redo: vi.fn(),
    select: vi.fn(),
    clearSelection: vi.fn(),
    setMaxBytes: vi.fn(),
    subscribe: vi.fn(() => () => {}),
    replaceDocument: vi.fn(),
  };
}

function form(node: unknown, band: 'header' | 'footer' = 'footer') {
  const controller = makeController(node);
  render(
    <I18nProvider locale="en">
      <BandForm
        controller={controller}
        path={band === 'footer' ? PATH : 'sections.header'}
        band={band}
        capabilities={undefined}
      />
    </I18nProvider>,
  );
  return controller;
}

const AUTHORED = { repeat: 'every_page', height: 40, items: [] };

describe('BandForm', () => {
  it('names the band with the same word the layer tree uses', () => {
    form(AUTHORED, 'header');
    expect(screen.getByRole('heading', { name: 'Header' })).toBeTruthy();
  });
});

describe('CellPanel routing', () => {
  function cell(path: string) {
    render(
      <I18nProvider locale="en">
        <CellPanel
          controller={makeController(AUTHORED)}
          path={path}
          groups={null}
          params=""
          fontFamilies={[]}
        />
      </I18nProvider>,
    );
  }

  it('routes both band paths to the band form', () => {
    cell('sections.header');
    expect(screen.getByRole('heading', { name: 'Header' })).toBeTruthy();
  });

  it('still routes a table COLUMN to its own form — the arm the band arm sits in front of', () => {
    const controller = makeController(AUTHORED);
    // The band arm is tried FIRST, so this is the regression it could cause.
    (controller as { read: (path: string) => unknown }).read = (path: string) =>
      path === 'sections.body.items[0]'
        ? { type: 'table', data: { key: 'rows' }, columns: [{ label: 'Name' }] }
        : undefined;
    render(
      <I18nProvider locale="en">
        <CellPanel
          controller={controller}
          path="sections.body.items[0].columns[0]"
          groups={null}
          params=""
          fontFamilies={[]}
        />
      </I18nProvider>,
    );
    expect(screen.queryByRole('heading', { name: 'Footer' })).toBeNull();
    expect(screen.getByDisplayValue('Name')).toBeTruthy();
  });

  it('does NOT treat a path inside a band as the band itself', () => {
    // It falls through to the unsupported card — an item in a band is an item.
    cell('sections.footer.items[0]');
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});

describe('BandForm — deleting the band', () => {
  it('removes an EMPTY band at once, as one op, and clears the selection', () => {
    const controller = form(AUTHORED);
    fireEvent.click(screen.getByText('Delete footer'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(controller.apply).toHaveBeenCalledWith({
      op: 'removeKey',
      keys: ['sections', 'footer'],
    });
    expect(controller.clearSelection).toHaveBeenCalled();
  });

  it('asks first when the band holds items, saying how many go with it', () => {
    const controller = form({ ...AUTHORED, items: [{ type: 'text' }, { type: 'text' }] }, 'header');
    fireEvent.click(screen.getByText('Delete header'));
    expect(controller.apply).not.toHaveBeenCalled();
    expect(
      screen.getByText('Items in it: 2. They are deleted with it (you can undo).'),
    ).toBeTruthy();
    fireEvent.click(screen.getByText('Delete'));
    expect(controller.apply).toHaveBeenCalledWith({
      op: 'removeKey',
      keys: ['sections', 'header'],
    });
  });

  it('cancelling the confirm deletes nothing', () => {
    const controller = form({ ...AUTHORED, items: [{ type: 'text' }] });
    fireEvent.click(screen.getByText('Delete footer'));
    fireEvent.click(screen.getByText('Cancel'));
    expect(controller.apply).not.toHaveBeenCalled();
    expect(controller.clearSelection).not.toHaveBeenCalled();
  });

  it('keeps the selection when the removal is refused', () => {
    const controller = form(AUTHORED);
    (controller.apply as ReturnType<typeof vi.fn>).mockReturnValue({
      ok: false,
      error: { code: 'key_not_found', message: 'x' },
    });
    fireEvent.click(screen.getByText('Delete footer'));
    expect(controller.clearSelection).not.toHaveBeenCalled();
  });
});

it('Escape dismisses the band-delete confirm without deleting', () => {
  const controller = form({ ...AUTHORED, items: [{ type: 'text' }] });
  fireEvent.click(screen.getByText('Delete footer'));
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(controller.apply).not.toHaveBeenCalled();
});
