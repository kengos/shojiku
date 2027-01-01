// What a section of the decoration tab says while it is closed, against what is in
// it, driven through PropertyPanel over a real editor. A value in the file is named
// closed wherever it has a row, with no effect there or not.

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { flowDocument, ITEM } from '../testkit/entryTable/entry';
import { PropertyPanel } from './PropertyPanel';

const ITEMS = {
  text: 'type: text, text: a',
  container: 'type: container, items: []',
  ellipse: 'type: ellipse',
  paper: 'type: char_grid, text: a, grid: { charsPerLine: 5, lines: 2 }, styleNames: [ s ]',
  table: 'type: table, data: { key: rows }, columns: [ { header: a } ]',
} as const;

interface PanelProps {
  readonly text: string;
  readonly capabilities?: readonly string[];
}

function Harness({ text, capabilities }: PanelProps) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path={ITEM} capabilities={capabilities} />
    </I18nProvider>
  );
}

const toggles = (expanded: boolean) =>
  document.querySelectorAll(`h3 button[aria-expanded="${expanded}"]`);

/** What the section `title` says while closed, for the item of the document `text`. */
function closedIn(title: string, text: string, capabilities?: readonly string[]) {
  render(<Harness text={text} capabilities={capabilities} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
  for (const toggle of toggles(true)) {
    fireEvent.click(toggle);
  }
  const said = Array.from(toggles(false), (toggle) =>
    Array.from(toggle.querySelectorAll('span'), (part) => part.textContent),
  );
  return said.find(([name]) => name === title)?.[1];
}

/** The same for an item with `style`. */
function closed(
  title: string,
  type: keyof typeof ITEMS,
  style: string,
  capabilities?: readonly string[],
) {
  const named = 'styles: { s: { borderWidth: 3 } }\n';
  const text = named + flowDocument(`{ ${ITEMS[type]}, style: { ${style} } }`);
  return closedIn(title, text, capabilities);
}

describe('a closed section', () => {
  const BORDER = ['style.border'];

  it.each([
    // An engine with a border and no line types: the picture leaves the key out.
    ['container', 'borderStyle: dashed', BORDER, 'Border type Dashed'],
    ['container', 'borderWidth: 1, borderStyle: dashed', BORDER, 'Border on · Border type Dashed'],
    // An engine without a border: each of its keys has a row.
    ['container', 'borderWidth: 0', [], 'Border width 0pt'],
    ['container', 'borderWidth: 1', [], 'Border width 1pt'],
    ['container', 'borderColor: "#ff0000"', [], 'Border color #ff0000'],
    ['container', 'backgroundColor: true', [], 'Background On'],
    [
      'container',
      'backgroundColor: "#ffffff", borderRadius: 4',
      undefined,
      'Fill #ffffff · Corner radius 4pt',
    ],
    // The one outline of a mark takes neither key.
    ['ellipse', 'borderStyle: dashed', undefined, 'Border type Dashed'],
    [
      'ellipse',
      'borderWidth: 2, borderColor: "#ff0000", borderRadius: 4, backgroundColor: "#ffffff"',
      undefined,
      '2pt · #ff0000 · Fill #ffffff · Corner radius 4pt',
    ],
    ['ellipse', 'backgroundColor: true', [], 'Background On'],
  ] as const)('of the fill of a %s with %s names it', (type, style, capabilities, said) => {
    expect(closed('Fill and border', type, style, capabilities)).toBe(said);
  });

  it('of the fill of manuscript paper says nothing of the border of a named style', () => {
    expect(closed('Fill', 'paper', '')).toBe('Not set');
  });

  it.each([
    ['borderWidth: { top: 1 }', undefined, 'Border width (one per side)'],
    [
      'borderWidth: { top: 1 }, borderColor: { top: "#ff0000" }',
      undefined,
      'Border width (one per side) · Border color (one per side)',
    ],
    // Each has its own reason.
    [
      'borderWidth: { top: 1 }, backgroundColor: red',
      undefined,
      "Background (can't be shown here) · Border width (one per side)",
    ],
    [
      'borderWidth: { top: 1 }, borderColor: red',
      undefined,
      "Border width (one per side) · Border color (can't be shown here)",
    ],
    ['borderWidth: [ 1 ]', undefined, "Border width (can't be shown here)"],
    // Without borders in the engine the row has no field for one value either.
    ['borderWidth: { top: 1 }', [], "Border width (can't be shown here)"],
    // It stands among the keys the section has no words of its own for.
    [
      'borderWidth: { top: 1 }, borderRadius: 4, backgroundColor: "#ffffff"',
      undefined,
      'Fill #ffffff · Border width (one per side) · Corner radius 4pt',
    ],
  ] as const)(
    'of the outline of an ellipse with %s on an engine with %j says what its rows say',
    (style, capabilities, said) => {
      expect(closed('Fill and border', 'ellipse', style, capabilities)).toBe(said);
    },
  );

  it.each([
    ['text', 'fontFamily: 2', undefined, '2'],
    ['text', 'fontWeight: 700', [], 'Weight 700'],
    ['text', 'letterSpacing: true, fontSize: 9', [], '9pt · Letter spacing On'],
    ['text', 'letterSpacing: 2', [], 'Letter spacing 2pt'],
    ['container', 'verticalAlign: true', undefined, 'Vertical alignment On'],
    ['container', 'verticalAlign: middle', undefined, 'Middle'],
    ['container', 'textDecoration: underline', undefined, 'Underline'],
    ['container', 'textDecoration: none', undefined, 'Underline & strikethrough None'],
    ['container', 'textDecoration: wavy', undefined, 'Underline & strikethrough wavy'],
  ] as const)('of the text of a %s with %s names it', (type, style, capabilities, said) => {
    expect(closed('Text', type, style, capabilities)).toBe(said);
  });

  it.each([
    ['Vertical text & line breaks', 'writingMode: true', 'Writing direction On'],
    [
      'Vertical text & line breaks',
      'lineBreak: true, writingMode: vertical_rl',
      'Vertical · Line-break rules On',
    ],
    ['Overflow', 'overflow: true', 'Content overflow On'],
    ['Overflow', 'overflow: hidden, lineHeight: 2', 'Cut off at the edge'],
    ['Opacity', 'opacity: true', 'Opacity On'],
    ['Opacity', 'opacity: false', 'Opacity Off'],
    ['Opacity', 'opacity: 0.5', '50%'],
  ])('%s names %s, which the engine does not take', (title, style, said) => {
    expect(closed(title, 'text', style, [])).toBe(said);
  });

  // The row of an empty text has no value to show either, and says so; nor has that of
  // spaces alone.
  it.each([
    ['ellipse', 'Text', 'letterSpacing: " "', undefined, 'Letter spacing'],
    [
      'text',
      'Vertical text & line breaks',
      'textCombineUpright: " "',
      undefined,
      'Horizontal in vertical',
    ],
    ['ellipse', 'Text', 'textAlign: ""', undefined, 'Text alignment'],
    ['ellipse', 'Text', 'fontSize: ""', undefined, 'Font size'],
    ['container', 'Fill and border', 'borderColor: ""', [], 'Border color'],
    ['text', 'Text', 'fontSize: "1zz", fontWeight: bold', undefined, 'Bold · Font size'],
  ] as const)(
    'of a %s says of %s with %s that the value cannot be shown, and names it',
    (type, title, style, capabilities, named) => {
      const unshown = "This setting has a value that can't be shown or changed here.";
      expect(closed(title, type, style, capabilities)).toBe(`${named} (can't be shown here)`);
      // The sentence is the row's, which the closed section does not draw.
      expect(screen.queryByText(unshown)).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${title}`) }));
      expect(screen.getAllByText(unshown)).toHaveLength(1);
    },
  );

  it.each([
    ['Text (whole table)', 'fontFamily: 2', '2'],
    ['Border', 'borderRadius: 4', 'Grid 0.5pt (default) · Corner radius 4pt'],
    ['Border', 'borderWidth: 0, borderColor: "#ff0000"', 'No grid'],
    ['Border', 'borderWidth: 0, borderRadius: 4', 'No grid · Corner radius 4pt'],
    [
      'Border',
      'borderWidth: { top: 1 }, borderRadius: 50%',
      'Outer frame (per side) · Corner radius 50%',
    ],
    [
      'Border',
      'borderColor: "#ff0000", borderStyle: dashed',
      'Grid 0.5pt (default) · Dashed · #ff0000',
    ],
  ])('%s of a table names %s', (title, style, said) => {
    expect(closed(title, 'table', style)).toBe(said);
  });

  // The item's own value comes first, whatever it is, so the named style's is not drawn.
  it.each([
    [
      'borderWidth: [ 1 ], backgroundColor: true',
      undefined,
      "#00ff00 · Background (can't be shown here) · Border width (can't be shown here)",
    ],
    ['borderColor: [ 1 ]', undefined, "3pt · Fill #123456 · Border color (can't be shown here)"],
    ['backgroundColor: true', [], '3pt · #00ff00 · Background On'],
    ['', undefined, '3pt · #00ff00 · Fill #123456'],
  ] as const)(
    'of an ellipse with %s on an engine with %j says of its named style what is in effect',
    (style, capabilities, said) => {
      const named =
        'styles: { s: { borderWidth: 3, borderColor: "#00ff00", backgroundColor: "#123456" } }';
      const item = flowDocument(`{ ${ITEMS.ellipse}, styleNames: [ s ], style: { ${style} } }`);
      expect(closedIn('Fill and border', `${named}\n${item}`, capabilities)).toBe(said);
    },
  );

  it.each([
    ['', 'From style "s" (each side has its own border)'],
    ['borderWidth: [ 1 ]', "Border width (can't be shown here)"],
  ])('of an ellipse with %s names a border by side of its named style in effect', (style, said) => {
    const named = 'styles: { s: { borderWidth: { top: 1 } } }';
    const item = flowDocument(`{ ${ITEMS.ellipse}, styleNames: [ s ], style: { ${style} } }`);
    expect(closedIn('Fill and border', `${named}\n${item}`)).toBe(said);
  });

  // The picture of the border has no words for these, but they are set.
  it.each([
    ['Border', 'table', 'borderWidth: abc', undefined],
    ['Border', 'table', 'borderWidth: [ 1 ]', undefined],
    ['Border', 'table', 'borderWidth: "2"', undefined],
    ['Fill and border', 'container', 'borderWidth: abc', undefined],
    ['Fill and border', 'container', 'borderWidth: 0', undefined],
    ['Fill and border', 'container', 'borderColor: "#ff0000"', undefined],
    ['Fill and border', 'container', 'borderStyle: dashed', undefined],
    [
      'Fill and border',
      'container',
      'borderWidth: abc, backgroundColor: "#ffffff"',
      'Fill #ffffff',
    ],
    ['Fill and border', 'container', 'borderWidth: ~', 'Not set'],
    ['Fill and border', 'container', '', 'Not set'],
    // Another section says nothing of the border.
    ['Text', 'container', 'borderWidth: 1', 'Not set'],
  ] as const)(
    '%s of a %s with %s says "Not set" only where nothing is',
    (title, type, style, said) => {
      expect(closed(title, type, style)).toBe(said);
    },
  );

  it('of the border of a table has no words for a width of a named style that is none', () => {
    const text = `styles: { s: { borderWidth: abc } }\n${flowDocument(`{ ${ITEMS.table}, styleNames: [ s ] }`)}`;
    expect(closedIn('Border', text)).toBeUndefined();
  });

  it.each(['borderWidth: abc', 'borderColor: "#ff0000"'])(
    'of a fill has no words for %s of a named style, which the picture shows',
    (named) => {
      const text = `styles: { s: { ${named} } }\n${flowDocument(`{ ${ITEMS.container}, styleNames: [ s ] }`)}`;
      expect(closedIn('Fill and border', text, BORDER)).toBeUndefined();
    },
  );

  it('of a fill says that nothing is set where the picture has no line type to show', () => {
    const text = `styles: { s: { borderStyle: dashed } }\n${flowDocument(`{ ${ITEMS.container}, styleNames: [ s ] }`)}`;
    expect(closedIn('Fill and border', text, BORDER)).toBe('Not set');
  });

  const TABLE_BORDER = ['table.style', ...BORDER];

  it.each([
    ['borderRadius: 4', TABLE_BORDER, 'Grid 0.5pt (default) · Corner radius 4pt'],
    // An engine with a border and no line types: the picture leaves the key out.
    ['borderStyle: dashed', TABLE_BORDER, 'Grid 0.5pt (default) · Border type Dashed'],
    ['borderWidth: 1, borderStyle: dashed', TABLE_BORDER, 'Grid 1pt · Border type Dashed'],
    [
      'borderStyle: dashed',
      [...TABLE_BORDER, 'style.borderStyle'],
      'Grid 0.5pt (default) · Dashed',
    ],
    // An engine that takes no style of a table has no picture: each key has a row.
    ['borderWidth: 1, borderRadius: 4', BORDER, 'Border width 1pt · Corner radius 4pt'],
  ])('Border of a table with %s on an engine with %j says %s', (style, capabilities, said) => {
    expect(closed('Border', 'table', style, capabilities)).toBe(said);
  });
});
