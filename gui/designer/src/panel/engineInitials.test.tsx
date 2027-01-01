// What an unset key means comes from the engine's key catalog. Each case starts
// a key at another value, as an engine release would, and expects the panel to
// follow: what a field states while unset, and which pick is written as nothing.

import { Editor, type StyleSurface } from '@shojiku/designer-core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type EditorController, useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { itemShape, releaseCatalog, restoreCatalog, shapeKey } from '../testkit/catalogRelease';
import { AlignControl } from '../toolbar/AlignControl';
import { alignedValue, alignWire } from '../toolbar/wire';
import { BorderDiagram } from './BorderDiagram';
import { readBorder } from './borderModel';
import { edgeOps } from './borderOps';
import { DocumentDefaults } from './DocumentDefaults';
import { sectionSummaries } from './docSections';
import { PropertyPanel } from './PropertyPanel';
import { borderParts } from './tableBorderSummary';

/** The values an engine release changes; empty = the catalog as it is. */
const release = vi.hoisted(() => ({
  root: {} as Record<string, unknown>,
  item: {} as Record<string, unknown>,
}));

vi.mock('@shojiku/designer-core', async (original) => {
  const core = await original<typeof import('@shojiku/designer-core')>();
  return {
    ...core,
    itemStyleInitial: (type: string, key: string) =>
      release.item[key] ?? release.root[key] ?? core.itemStyleInitial(type, key),
    surfaceInitial: (surface: StyleSurface, key: string) =>
      release.item[key] ?? release.root[key] ?? core.surfaceInitial(surface, key),
  };
});

afterEach(() => {
  release.root = {};
  release.item = {};
  restoreCatalog();
});

const P = 'sections.body.items[0]';
const UNSET = {
  value: '',
  cascade: '',
  own: '',
  origin: 'unset',
  styleName: '',
  cascadeOrigin: 'unset',
  cascadeStyleName: '',
} as const;
const border = (style: object) =>
  readBorder((path) => (path === P ? { type: 'rect', style } : undefined), P);

function Panel({ item }: { readonly item: string }) {
  const editor = useEditor(`sections:\n  body:\n    type: flow\n    items:\n      - ${item}\n`);
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path={P} />
    </I18nProvider>
  );
}

describe('a horizontal alignment', () => {
  it('shows the engine’s start while unset, and picking it writes nothing', () => {
    release.root = { textAlign: 'center' };
    expect(alignedValue('')).toBe('center');
    expect(alignWire(P, ['style', 'textAlign'], UNSET, 'center')).toBeNull();
    expect(alignWire(P, ['style', 'textAlign'], UNSET, 'left')).toEqual({
      op: 'setScalar',
      path: P,
      keys: ['style', 'textAlign'],
      value: 'left',
    });
  });

  it('is what the toolbar shows for a value it does not know', () => {
    release.root = { textAlign: 'center' };
    render(
      <I18nProvider locale="en">
        <AlignControl eff={UNSET} active="sideways" onPick={() => {}} />
      </I18nProvider>,
    );
    expect(screen.getByRole('button').getAttribute('data-align')).toBe('center');
  });
});

describe('a border style', () => {
  const PEN = { width: 1, color: '' };

  it('is written unless it is the engine’s own', () => {
    release.root = { borderStyle: 'dashed' };
    const written = (style: string) =>
      JSON.stringify(edgeOps(P, border({}), 'top', { ...PEN, style }));
    expect(written('dashed')).not.toContain('borderStyle');
    expect(written('solid')).toContain('borderStyle');
  });

  it('clears an edge that already draws the pen’s style by default', () => {
    release.root = { borderStyle: 'dashed' };
    const view = border({ borderWidth: { top: 1 } });
    expect(edgeOps(P, view, 'top', { ...PEN, style: 'dashed' })).toEqual([
      { op: 'removeKey', path: P, keys: ['style', 'borderWidth'] },
    ]);
  });

  it('is changed, not cleared, on an edge drawn in another style', () => {
    const view = border({ borderWidth: 1, borderStyle: 'dashed' });
    expect(edgeOps(P, view, 'top', { ...PEN, style: 'solid' })).toEqual([
      {
        op: 'putValue',
        path: P,
        keys: ['style', 'borderStyle'],
        value: { right: 'dashed', bottom: 'dashed', left: 'dashed' },
      },
    ]);
  });

  it('draws an unset one in the diagram as the engine does', () => {
    release.root = { borderStyle: 'dotted' };
    const { container } = render(
      <I18nProvider locale="en">
        <BorderDiagram view={border({ borderWidth: 2 })} isTable={false} onEdge={() => {}} />
      </I18nProvider>,
    );
    expect(container.querySelectorAll('line[stroke-dasharray="2 2"]')).toHaveLength(4);
  });

  it('is named in a table’s closed section unless it is the engine’s own', () => {
    release.root = { borderStyle: 'dashed' };
    const i18n = { t: (key: string) => key, locale: 'en' } as Parameters<typeof borderParts>[0];
    const named = (borderStyle: string) =>
      borderParts(i18n, border({ borderWidth: 1, borderStyle }), 1, ['borderStyle'])
        .map(({ words }) => words)
        .filter(Boolean);
    expect(named('dashed')).toEqual(['panel.tableSection.border.grid']);
    expect(named('solid')).toHaveLength(2);
  });
});

describe('a value an item type starts at on its own', () => {
  /** The panel with one tab open and every section in it unfolded. */
  function open(item: string, tab: string) {
    const { container } = render(<Panel item={item} />);
    fireEvent.click(screen.getByRole('tab', { name: tab }));
    for (const toggle of container.querySelectorAll('h3 button[aria-expanded="false"]')) {
      fireEvent.click(toggle);
    }
  }
  const placeholder = (label: string) =>
    (screen.getByLabelText(label) as HTMLInputElement).placeholder;

  const LINE = '{ type: line, from: { x: 0, y: 0 }, to: { x: 9, y: 0 } }';
  const OVERRIDES = 'x-shojiku-initial-overrides';

  it.each([
    ['a form mark', '{ type: ellipse }', 'Style', itemShape('ellipse')],
    ['the mark round a text', '{ type: text, text: hi, mark: {} }', 'Content', ['TextMark']],
  ])('is what the empty outline width of %s states', (_name, item, tab, place) => {
    open(item, tab);
    expect(placeholder('Border width')).toBe('1');
    cleanup();
    releaseCatalog(place, OVERRIDES, { borderWidth: 3 });
    open(item, tab);
    expect(placeholder('Border width')).toBe('3');
  });

  it('is what the empty width, type and opacity of a line state', () => {
    const stated = () => [
      placeholder('Line width'),
      (screen.getByLabelText('Line type') as HTMLSelectElement).selectedOptions[0].textContent,
      (screen.getByRole('textbox', { name: 'Opacity' }) as HTMLInputElement).placeholder,
    ];
    open(LINE, 'Style');
    expect(stated()).toEqual(['1', 'Solid (not set)', '100']);
    cleanup();
    for (const [key, value] of Object.entries({ width: 3, style: 'dashed', opacity: 0.3 })) {
      releaseCatalog(shapeKey('LineStyle', key), 'x-shojiku-initial', value);
    }
    open(LINE, 'Style');
    expect(stated()).toEqual(['3', 'Dashed (not set)', '30']);
  });

  it('is what the empty letter spacing of a table states', () => {
    releaseCatalog(itemShape('table'), OVERRIDES, { letterSpacing: 2 });
    open('{ type: table, data: { key: rows }, columns: [{ key: a, header: A }] }', 'Style');
    expect(placeholder('Letter spacing')).toBe('2');
  });

  it.each([
    ['0.5', {}],
    ['3', { borderWidth: 3 }],
  ])('is %s for a character grid’s ruling', (width, item) => {
    release.item = item;
    open('{ type: char_grid, text: hi, grid: { charsPerLine: 5, lines: 2 } }', 'Layout');
    expect(placeholder('Ruling width')).toBe(width);
  });

  it.each([
    ['header row', 'TableHeaderSpec', 'table.headerBand'],
    ['body rows', 'RowSpec', 'table.bodyBand'],
  ])('is said of a table’s %s', (_, shape, section) => {
    const overrides = { verticalAlign: 'bottom' };
    releaseCatalog(shapeKey(shape, 'style'), 'x-shojiku-initial-overrides', overrides);
    open('{ type: table, data: { key: rows }, columns: [{ key: a, header: A }] }', 'Style');
    const selects = screen.getAllByRole<HTMLSelectElement>('combobox', {
      name: 'Vertical alignment',
    });
    const [select] = selects.filter((one) => one.closest(`[data-section="${section}"]`) !== null);
    expect(select.options[0].textContent).toBe('Bottom (not set)');
  });
});

describe('the document’s default text', () => {
  function Defaults() {
    const editor = useEditor('sections:\n  body:\n    type: flow\n    items: []\n');
    return (
      <I18nProvider locale="en">
        <DocumentDefaults controller={editor} section="style" />
      </I18nProvider>
    );
  }

  it('shows the engine’s colour while none is set', () => {
    releaseCatalog(shapeKey('Style', 'color'), 'x-shojiku-initial', '#1d4ed8');
    const { container } = render(<Defaults />);
    expect(container.innerHTML).toContain('rgb(29, 78, 216)');
  });

  it('shows the engine’s size and alignment while none is set', () => {
    releaseCatalog(shapeKey('Style', 'fontSize'), 'x-shojiku-initial', 12);
    releaseCatalog(shapeKey('Style', 'textAlign'), 'x-shojiku-initial', 'center');
    render(<Defaults />);
    const size = screen.getByLabelText('Font size') as HTMLInputElement;
    expect([size.value, size.placeholder]).toEqual(['', '12']);
    expect(screen.getByLabelText('Text alignment').textContent).toContain('Center');
  });

  it('is summed up in the section rail by the engine’s size', () => {
    release.root = { fontSize: 12 };
    const editor = Editor.create('sections: {}\n');
    const t = (key: string, args?: object) => `${key} ${JSON.stringify(args)}`;
    const controller = { read: (path: string) => editor.read(path) } as EditorController;
    const { defaults } = sectionSummaries(controller, t);
    expect(defaults).toBe('defaults.sizeOnly {"size":"12"}');
  });
});
