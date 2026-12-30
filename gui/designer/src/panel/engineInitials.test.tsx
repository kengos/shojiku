// What an unset key means comes from the engine's key catalog. Each case starts
// a key at another value, as an engine release would, and expects the panel to
// follow: what a field states while unset, and which pick is written as nothing.

import { Editor, type StyleSurface } from '@shojiku/designer-core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type EditorController, useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { AlignControl } from '../toolbar/AlignControl';
import { alignedValue, alignWire } from '../toolbar/wire';
import { BorderDiagram } from './BorderDiagram';
import { readBorder } from './borderModel';
import { edgeOps } from './borderOps';
import { DocumentDefaults } from './DocumentDefaults';
import { sectionSummaries } from './docSections';
import { lineStyleOps, readLineStyle } from './lineModel';
import { PropertyPanel } from './PropertyPanel';
import { borderSummary } from './tableDecorationSummaries';

/** The values an engine release changes; empty = the catalog as it is. */
const release = vi.hoisted(() => ({
  root: {} as Record<string, unknown>,
  item: {} as Record<string, unknown>,
  line: {} as Record<string, unknown>,
  mark: {} as Record<string, unknown>,
}));

vi.mock('@shojiku/designer-core', async (original) => {
  const core = await original<typeof import('@shojiku/designer-core')>();
  return {
    ...core,
    itemStyleInitial: (type: string, key: string) =>
      release.item[key] ?? release.root[key] ?? core.itemStyleInitial(type, key),
    surfaceInitial: (surface: StyleSurface, key: string) =>
      release.item[key] ?? release.root[key] ?? core.surfaceInitial(surface, key),
    lineStyleInitial: (key: string) => release.line[key] ?? core.lineStyleInitial(key),
    textMarkInitialOverrides: () => ({ ...core.textMarkInitialOverrides(), ...release.mark }),
  };
});

afterEach(() => {
  release.root = {};
  release.item = {};
  release.line = {};
  release.mark = {};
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
    const i18n = { t: (key: string) => key, locale: 'en' } as Parameters<typeof borderSummary>[0];
    const named = (borderStyle: string) =>
      borderSummary(i18n, border({ borderWidth: 1, borderStyle }), 1);
    expect(named('dashed')).toBe('panel.tableSection.border.grid');
    expect(named('solid')).not.toBe('panel.tableSection.border.grid');
  });
});

describe('a line’s pattern', () => {
  it('reads as the engine’s own while unset, and picking it removes the key', () => {
    release.line = { style: 'dashed' };
    const view = readLineStyle(() => undefined, P, ['solid', 'dashed']);
    expect(view.style).toBe('dashed');
    expect(lineStyleOps(P, { ...view, style: 'solid' }, { style: 'dashed' })).toEqual([
      { op: 'removeKey', path: P, keys: ['style', 'style'] },
    ]);
    expect(lineStyleOps(P, view, { style: 'solid' })).toEqual([
      { op: 'setScalar', path: P, keys: ['style', 'style'], value: 'solid' },
    ]);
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

  it('is what a form mark’s empty outline width states', () => {
    open('{ type: ellipse, box: { w: 60, h: 40 } }', 'Style');
    expect(placeholder('Line width')).toBe('1');
  });

  it('follows the engine for a form mark', () => {
    release.item = { borderWidth: 3 };
    open('{ type: ellipse, box: { w: 60, h: 40 } }', 'Style');
    expect(placeholder('Line width')).toBe('3');
  });

  it.each([
    ['1', {}],
    ['3', { width: 3 }],
  ])('is %s for a line’s empty width', (width, line) => {
    release.line = line;
    open('{ type: line, from: { x: 0, y: 0 }, to: { x: 9, y: 0 } }', 'Style');
    expect(placeholder('Line width')).toBe(width);
  });

  it.each([
    ['1', {}],
    ['3', { borderWidth: 3 }],
  ])('is %s for the mark round a text', (width, mark) => {
    release.mark = mark;
    open('{ type: text, text: hi, mark: { type: ellipse } }', 'Content');
    expect(placeholder('Line width')).toBe(width);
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
    ['Middle', {}],
    ['Bottom', { verticalAlign: 'bottom' }],
  ])('checks %s for a table’s cells', (word, item) => {
    release.item = item;
    open('{ type: table, data: { key: rows }, columns: [{ key: a, header: A }] }', 'Style');
    const checked = screen
      .getAllByRole('group', { name: 'Vertical alignment' })
      .map((group) => within(group).getByRole('radio', { checked: true }).closest('label'));
    expect(checked.map((label) => label?.textContent)).toContain(word);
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
    release.root = { color: '#1d4ed8' };
    const { container } = render(<Defaults />);
    expect(container.innerHTML).toContain('rgb(29, 78, 216)');
  });

  it('shows the engine’s size and alignment while none is set', () => {
    release.root = { fontSize: 12, textAlign: 'center' };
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
