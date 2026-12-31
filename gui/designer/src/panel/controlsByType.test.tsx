// Which labelled controls the style tab shows, for the twelve item types that
// have one. Left out: the colour rows, whose name is not a label, and of a table
// everything but its text section. The lists are spelled out here, while the
// panel decides them from the engine's key catalog, so a wrong read of the
// catalog fails here. The second half adds a key to a type in the catalog, as an
// engine release would, and expects its control to appear.

import { itemStyleKeys } from '@shojiku/designer-core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import catalog from '../../../../engine/authoring/reference/catalog.schema.json';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { itemShape, releaseCatalog, restoreCatalog } from '../testkit/catalogRelease';
import { PropertyPanel } from './PropertyPanel';

/** The keys of an item itself that an engine release adds, as `<type>.<key>`.
 * Empty = the catalog as it is. */
const release = vi.hoisted(() => ({ item: [] as string[] }));
const KEYS = 'x-shojiku-style-keys';

vi.mock('@shojiku/designer-core', async (original) => {
  const core = await original<typeof import('@shojiku/designer-core')>();
  return {
    ...core,
    itemKeyFacts: (type: string, key: string) =>
      release.item.includes(`${type}.${key}`)
        ? { required: false, needs: [] }
        : core.itemKeyFacts(type, key),
  };
});

afterEach(() => {
  restoreCatalog();
  release.item = [];
});

const PATH = 'sections.body.items[0]';

interface PanelProps {
  readonly item: string;
  readonly capabilities?: readonly string[];
}

function Panel({ item, capabilities }: PanelProps) {
  const editor = useEditor(`sections:\n  body:\n    type: flow\n    items:\n      - ${item}\n`);
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path={PATH} capabilities={capabilities} />
    </I18nProvider>
  );
}

/** The style tab's section titles (`# …`) and control labels, in order, with
 * every section open. */
function styleTab(
  item: string,
  capabilities?: readonly string[],
): readonly (string | null | undefined)[] {
  const { container } = render(<Panel item={item} capabilities={capabilities} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
  for (const toggle of container.querySelectorAll('h3 button[aria-expanded="false"]')) {
    fireEvent.click(toggle);
  }
  return [...container.querySelectorAll('h3 button[aria-expanded], label, legend')].map((node) => {
    const text = node.querySelector('span')?.textContent || node.textContent;
    return node.tagName === 'BUTTON' ? `# ${text}` : text;
  });
}

const TYPOGRAPHY = ['Font size', 'Font family', 'Weight', 'Style', 'Text alignment'];
const WRAPPING = ['Line-break rules', 'Punctuation spacing', 'Hanging punctuation'];
const BORDER_BOX = ['# Fill and border', 'Line width', 'Line type', 'Corner radius'];
const OPACITY = ['# Opacity', 'Opacity'];
/** The named styles, and the name field that ends every tab. */
const END = ['# Styles', 'Styles defined once, applied here', 'Name (ID)'];
const TEXT = [
  '# Text',
  ...TYPOGRAPHY,
  'Line height',
  'Letter spacing',
  'Underline',
  'Strikethrough',
  'Vertical alignment',
  '# Vertical text & line breaks',
  'Writing direction',
  ...WRAPPING,
  '# Overflow',
  'Text overflow',
  ...BORDER_BOX,
  ...OPACITY,
  ...END,
];
const BOX = [...BORDER_BOX, ...OPACITY, ...END];
const MARK = ['# Fill and border', 'Border width', ...OPACITY, ...END];

const TODAY: readonly (readonly [string, string, readonly string[]])[] = [
  ['text', '{ type: text, text: hi }', TEXT],
  ['page_number', '{ type: page_number }', TEXT],
  [
    'list',
    '{ type: list, data: { key: rows } }',
    [
      '# Text',
      ...TYPOGRAPHY,
      'Line height',
      'Letter spacing',
      'Underline',
      'Strikethrough',
      '# Vertical text & line breaks',
      'Writing direction',
      ...BOX,
    ],
  ],
  [
    'container',
    '{ type: container, items: [] }',
    [
      '# Text',
      ...TYPOGRAPHY,
      'Line height',
      'Letter spacing',
      '# Vertical text & line breaks',
      'Writing direction',
      ...WRAPPING,
      '# Overflow',
      'Content overflow',
      ...BOX,
    ],
  ],
  [
    'char_grid',
    '{ type: char_grid, text: hi, grid: { charsPerLine: 5, lines: 2 } }',
    ['# Text', ...TYPOGRAPHY, '# Fill', ...OPACITY, ...END],
  ],
  ['rect', '{ type: rect, box: { w: 10, h: 10 } }', BOX],
  ['image', '{ type: image, src: a }', BOX],
  ['qr_code', '{ type: qr_code, text: hi }', BOX],
  ['ellipse', '{ type: ellipse }', MARK],
  ['checkbox', '{ type: checkbox }', MARK],
  [
    'line',
    '{ type: line, from: { x: 0, y: 0 }, to: { x: 9, y: 0 } }',
    ['# Line', 'Line type', 'Line width', ...OPACITY, 'Name (ID)'],
  ],
];

const TABLE = '{ type: table, data: { key: rows }, columns: [] }';

describe('the controls on the style tab', () => {
  it.each(TODAY)('%s', (_type, item, expected) => {
    expect(styleTab(item)).toEqual(expected);
  });

  it('table: one vertical alignment for the whole table, then the keys its cells inherit', () => {
    const shown = styleTab(TABLE);
    const from = shown.indexOf('# Text (whole table)');
    expect(shown.slice(from, shown.indexOf('# Border'))).toEqual([
      '# Text (whole table)',
      'Font family',
      'Font size',
      'Bold',
      'Italic',
      'Text alignment',
      'Left',
      'Center',
      'Right',
      'Vertical alignment',
      'Top',
      'Middle',
      'Bottom',
      'Letter spacing',
      '# Vertical text & line breaks',
      'Writing direction',
      ...WRAPPING,
    ]);
  });
});

describe('a key an older engine takes on no type', () => {
  it('has no control until the engine declares it', () => {
    const LETTERS = '{ type: text, text: hi }';
    expect(styleTab(LETTERS, ['style.letterSpacing'])).toContain('Letter spacing');
    cleanup();
    expect(styleTab(LETTERS, ['style.verticalAlign'])).not.toContain('Letter spacing');
  });
});

describe('a key the engine starts to take on a type', () => {
  const LIST = '{ type: list, data: { key: rows } }';
  const CONTAINER = '{ type: container, items: [] }';
  const LINE = '{ type: line, from: { x: 0, y: 0 }, to: { x: 9, y: 0 } }';
  const STYLE: readonly (readonly [string, string, string, string])[] = [
    ['list', 'verticalAlign', LIST, 'Vertical alignment'],
    ['list', 'lineBreak', LIST, 'Line-break rules'],
    ['list', 'textOverflow', LIST, '# Overflow'],
    ['container', 'textDecoration', CONTAINER, 'Underline'],
    ['container', 'verticalAlign', CONTAINER, 'Vertical alignment'],
  ];

  it.each(STYLE)('%s.%s gets its control', (type, key, item, label) => {
    releaseCatalog(itemShape(type), KEYS, [...itemStyleKeys(type), key]);
    expect(styleTab(item)).toContain(label);
  });

  it('an item type the engine adds gets the controls of its box, and none for a text', () => {
    const properties = { type: { const: 'gauge' }, box: {} };
    const gauge = { properties, [KEYS]: ['borderWidth', 'borderStyle', 'opacity'] };
    releaseCatalog(['Item'], 'oneOf', [...catalog.$defs.Item.oneOf, gauge]);
    const shown = styleTab('{ type: gauge }');
    expect(shown.filter((name) => name?.startsWith('# '))).toEqual([
      '# Fill and border',
      '# Opacity',
    ]);
  });

  it('line.styleNames gets the named-style picker', () => {
    release.item = ['line.styleNames'];
    expect(styleTab(LINE)).toContain('# Styles');
  });
});
