// The settings of the document outside its items that are rows of the key catalog:
// those of a header or footer band, of the body and of the page. Driven through the
// panel or the page setup over a REAL editor: what each shows, the bytes an edit
// leaves, and what a value the row cannot edit looks like.

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import {
  addCatalogKey,
  releaseCatalog,
  restoreCatalog,
  shapeKey,
  stateInCatalog,
} from '../testkit/catalogRelease';
import { UNIT_HINT_EN } from '../testkit/unitHint';
import { PageSetup } from './PageSetup';
import { PropertyPanel } from './PropertyPanel';
import type { PlacementGeometry } from './placementGeometry';

afterEach(restoreCatalog);

/** The panel of what `path` names, or the page setup without one. */
function Panel({
  text,
  path,
  capabilities,
  geometry,
}: {
  readonly text: string;
  readonly path?: string;
  readonly capabilities?: readonly string[];
  readonly geometry?: PlacementGeometry;
}) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      {path === undefined ? (
        <PageSetup controller={editor} capabilities={capabilities} />
      ) : (
        <PropertyPanel
          controller={editor}
          path={path}
          capabilities={capabilities}
          geometry={geometry}
        />
      )}
      <button type="button" onClick={editor.undo}>
        undo
      </button>
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

const UNSHOWN = "This setting has a value that can't be shown or changed here.";
const SHADE = { enum: ['light', 'dark'] };

const doc = () => screen.getByTestId('doc').textContent;
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const press = (name: string) => fireEvent.click(button(name));
const input = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const type = (name: string, value: string) => fireEvent.blur(input(name), { target: { value } });
const select = (name: string) => screen.getByRole<HTMLSelectElement>('combobox', { name });
const pick = (name: string, value: string) => fireEvent.change(select(name), { target: { value } });
const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name });
const optionsOf = (name: string) =>
  Array.from(select(name).options).map((option) => option.textContent);

describe.each(['header', 'footer'])('the settings of a %s band', (band) => {
  const text = (keys = 'items: []') =>
    `sections:\n  ${band}: { ${keys} }\n  body: { type: flow, items: [] }\n`;
  const open = (keys?: string, capabilities?: readonly string[]) =>
    render(<Panel text={text(keys)} path={`sections.${band}`} capabilities={capabilities} />);

  it('has a row for a key the engine added, which is written and removed', () => {
    addCatalogKey(['Band'], 'shade', SHADE);
    open();
    press('More settings');
    pick('shade', 'dark');
    expect(doc()).toBe(text('items: [], shade: dark'));
    press('Clear shade');
    expect(doc()).toBe(text());
    expect(document.activeElement).toBe(select('shade'));
  });

  it('gives the focus to the first setting when the last key it can only remove goes', () => {
    addCatalogKey(['Band'], 'shade', { ...SHADE, 'x-shojiku-capability': 'band.shade' });
    open('items: [], shade: dark', []);
    press('More settings (1 set)');
    press('Clear shade');
    expect(doc()).toBe(text());
    expect(screen.queryByText('More settings')).toBeNull();
    expect(document.activeElement).toBe(select('Prints on'));
  });

  it('is in the panel of properties', () => {
    open();
    expect(screen.getByRole('complementary', { name: 'Properties' })).toBeTruthy();
  });

  it('names the pages it is on while unset, and writes the ones picked', () => {
    open();
    expect(optionsOf('Prints on')).toEqual([
      'Every page (not set)',
      'Every page',
      'First page only',
      'All but the first page',
      'Last page only',
    ]);
    expect(screen.queryByRole('button', { name: /^Clear/ })).toBeNull();
    pick('Prints on', 'last_page');
    expect(doc()).toBe(text('items: [], repeat: last_page'));
    // The engine's own is written too, and × is what takes the key away.
    pick('Prints on', 'every_page');
    expect(doc()).toBe(text('items: [], repeat: every_page'));
    press('Clear Prints on');
    expect(doc()).toBe(text());
    expect(document.activeElement).toBe(select('Prints on'));
    press('undo');
    expect(doc()).toBe(text('items: [], repeat: every_page'));
  });

  it('follows the engine to other pages of its own', () => {
    releaseCatalog(shapeKey('Band', 'repeat'), 'x-shojiku-initial', 'last_page');
    open();
    expect(optionsOf('Prints on')[0]).toBe('Last page only (not set)');
  });

  it('shows a word the engine does not know as it is spelled', () => {
    open('items: [], repeat: odd_pages');
    expect(select('Prints on').value).toBe('odd_pages');
    expect(optionsOf('Prints on')).toContain('odd_pages');
  });

  it('takes a height in points, and nothing for a unit or a word', () => {
    open('items: [], height: 40');
    for (const [typed, written] of [
      ['72', '72'],
      ['-3', '-3'],
      ['12.5', '12.5'],
    ]) {
      type('Height', typed);
      expect(doc()).toBe(text(`items: [], height: ${written}`));
    }
    for (const typed of ['4mm', '50%', 'tall']) {
      type('Height', typed);
      expect(doc(), typed).toBe(text('items: [], height: 12.5'));
      expect(input('Height').value).toBe('12.5');
    }
    expect(screen.queryByText(UNIT_HINT_EN)).toBeNull();
    type('Height', '');
    expect(doc()).toBe(text());
  });

  it('steps the height by 4, and not while it is unset', () => {
    open('items: [], height: 40.0625');
    press('Increase Height');
    expect(doc()).toBe(text('items: [], height: 44.0625'));
    press('Decrease Height');
    press('Clear Height');
    expect(doc()).toBe(text());
    expect(document.activeElement).toBe(input('Height'));
    expect(input('Height').placeholder).toBe('');
    expect([button('Increase Height').disabled, button('Decrease Height').disabled]).toEqual([
      true,
      true,
    ]);
  });

  it('says what the height is', () => {
    open();
    press('About Height');
    expect(screen.getByText(/Nominal height of the band/)).toBeTruthy();
  });

  it('says so of values it cannot show, and × removes them', () => {
    open('items: [], repeat: [ last_page ], height: "4mm"');
    expect(screen.getAllByText(UNSHOWN)).toHaveLength(2);
    press('Clear Prints on');
    press('Clear Height');
    expect(doc()).toBe(text());
  });

  it('counts a `~` as unset, and writes over it', () => {
    open('items: [], repeat: ~, height: ~');
    expect(select('Prints on').selectedOptions[0].textContent).toBe('Every page (not set)');
    type('Height', '40');
    expect(doc()).toBe(text('items: [], repeat: ~, height: 40'));
  });

  it('is left out where the engine does not have it, and can be removed where it is set', () => {
    stateInCatalog(shapeKey('Band', 'repeat'), 'x-shojiku-capability', 'band.repeat');
    const { unmount } = open('items: []', []);
    expect(screen.queryByText('Prints on')).toBeNull();
    unmount();
    open('items: [], repeat: last_page', []);
    expect(screen.getByRole('group', { name: 'Prints on' }).textContent).toBe('Last page only');
    press('Clear Prints on');
    expect(doc()).toBe(text());
    expect(document.activeElement).toBe(input('Height'));
  });

  it.each(['~', '3', '[ a ]'])('makes no band of %s', (written) => {
    const source = `sections:\n  ${band}: ${written}\n  body: { type: flow, items: [] }\n`;
    render(<Panel text={source} path={`sections.${band}`} />);
    expect(
      screen.getByRole('heading', { name: band === 'header' ? 'Header' : 'Footer' }),
    ).toBeTruthy();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});

describe('the space between the items of a flowing body', () => {
  const text = (keys = 'items: []') => `sections:\n  body: { type: flow, ${keys} }\n`;
  const open = (keys?: string, capabilities?: readonly string[]) =>
    render(<Panel text={text(keys)} path="sections.body" capabilities={capabilities} />);
  const GAP = 'Space between items';

  it('takes a length and a share of the height, and nothing the engine refuses', () => {
    open();
    expect(input(GAP).placeholder).toBe('0');
    expect(screen.getAllByText(UNIT_HINT_EN).length).toBeGreaterThan(0);
    for (const [typed, written] of [
      ['5%', '5%'],
      ['4mm', '4mm'],
      ['20000', '20000'],
      ['6', '6'],
    ]) {
      type(GAP, typed);
      expect(doc()).toBe(text(`items: [], gap: ${written}`));
    }
    for (const typed of ['-3', '-5%', 'wide']) {
      type(GAP, typed);
      expect(doc(), typed).toBe(text('items: [], gap: 6'));
      expect(input(GAP).value).toBe('6');
    }
    press(`Clear ${GAP}`);
    expect(doc()).toBe(text());
    expect(document.activeElement).toBe(input(GAP));
    press('undo');
    expect(doc()).toBe(text('items: [], gap: 6'));
  });

  it('steps by 1 from its own value or the unset one, not below 0, and not a share', () => {
    open();
    press(`Increase ${GAP}`);
    expect(doc()).toBe(text('items: [], gap: 1'));
    type(GAP, '0');
    expect(button(`Decrease ${GAP}`).disabled).toBe(true);
    type(GAP, '5%');
    expect(button(`Increase ${GAP}`).disabled).toBe(true);
  });

  it('follows the engine to another space of its own', () => {
    releaseCatalog(['Body', 'oneOf', 'flow', 'properties', 'gap'], 'x-shojiku-initial', 7);
    open();
    expect(input(GAP).placeholder).toBe('7');
    press(`Increase ${GAP}`);
    expect(doc()).toBe(text('items: [], gap: 8'));
  });

  it.each(['-3', 'wide', '[ 1 ]', '" "'])('says it cannot show %s, and × removes it', (gap) => {
    open(`items: [], gap: ${gap}`);
    expect(screen.getAllByText(UNSHOWN)).toHaveLength(1);
    expect(screen.queryByRole('textbox', { name: GAP })).toBeNull();
    press(`Clear ${GAP}`);
    expect(doc()).toBe(text());
    expect(document.activeElement).toBe(input(GAP));
  });

  it('counts a `~` as unset, and writes over it', () => {
    open('items: [], gap: ~');
    expect(input(GAP).value).toBe('');
    type(GAP, '3');
    expect(doc()).toBe(text('items: [], gap: 3'));
  });

  it('is left out where the engine does not have it, and can be removed where it is set', () => {
    stateInCatalog(
      ['Body', 'oneOf', 'flow', 'properties', 'gap'],
      'x-shojiku-capability',
      'body.gap',
    );
    const { unmount } = open('items: []', []);
    expect(screen.queryByText(GAP)).toBeNull();
    unmount();
    open('items: [], gap: 5', []);
    expect(screen.getByRole('group', { name: GAP }).textContent).toBe('5pt');
    press(`Clear ${GAP}`);
    expect(doc()).toBe(text());
    expect(document.activeElement).toBe(radio('Flow'));
  });
});

describe.each([
  ['flow', 'Flow', 'absolute', 'Fixed position'],
  ['absolute', 'Fixed position', 'flow', 'Flow'],
])('a body whose type is %s', (type, placement, otherType, otherPlacement) => {
  const text = (keys = '') => `sections:\n  body: { type: ${type}, items: []${keys} }\n`;

  it('has a row for a key the engine added, which is written and removed', () => {
    addCatalogKey(['Body', 'oneOf', type], 'shade', SHADE);
    render(<Panel text={text()} path="sections.body" />);
    press('More settings');
    pick('shade', 'dark');
    expect(doc()).toBe(text(', shade: dark'));
    press('Clear shade');
    expect(doc()).toBe(text());
    expect(document.activeElement).toBe(select('shade'));
  });

  it('gives the focus to the placement in use when the last key it can only remove goes', () => {
    addCatalogKey(['Body', 'oneOf', type], 'shade', {
      ...SHADE,
      'x-shojiku-capability': 'body.shade',
    });
    render(<Panel text={text(', shade: dark')} path="sections.body" capabilities={[]} />);
    press('More settings (1 set)');
    press('Clear shade');
    expect(doc()).toBe(text());
    expect(screen.queryByText('More settings')).toBeNull();
    expect(document.activeElement).toBe(radio(placement));
    expect(radio(placement).checked).toBe(true);
  });

  it('leaves behind the keys the other kind does not have when it is switched', () => {
    addCatalogKey(['Body', 'oneOf', type], 'shade', SHADE);
    addCatalogKey(['Body', 'oneOf', type], 'tint', SHADE);
    addCatalogKey(['Body', 'oneOf', otherType], 'tint', SHADE);
    const before = text(', shade: dark, tint: light');
    render(
      <Panel
        text={before}
        path="sections.body"
        geometry={{ boxes: { pages: [[]] }, margin: [0, 0, 0, 0], fresh: true }}
      />,
    );
    fireEvent.click(radio(otherPlacement));
    expect(doc()).toBe(`sections:\n  body: { type: ${otherType}, items: [], tint: light }\n`);
    press('undo');
    expect(doc()).toBe(before);
  });

  it('is in the panel of properties', () => {
    render(<Panel text={text()} path="sections.body" />);
    expect(screen.getByRole('complementary', { name: 'Properties' })).toBeTruthy();
  });

  it('has no such rows while the engine has no key without a place', () => {
    render(<Panel text={text()} path="sections.body" />);
    expect(screen.queryByText('More settings')).toBeNull();
  });
});

describe('the settings of the page', () => {
  const text = (page?: string) =>
    `${page === undefined ? '' : `page: ${page}\n`}sections:\n  body: { type: flow, items: [] }\n`;
  const open = (page?: string, capabilities?: readonly string[]) =>
    render(<Panel text={text(page)} capabilities={capabilities} />);

  it('has a row for a key the engine added, which is written and removed', () => {
    addCatalogKey(['PageSpec'], 'shade', SHADE);
    open('{ size: A4 }');
    press('More settings');
    pick('shade', 'dark');
    expect(doc()).toBe(text('{ size: A4, shade: dark }'));
    press('Clear shade');
    expect(doc()).toBe(text('{ size: A4 }'));
    expect(document.activeElement).toBe(select('shade'));
  });

  it('gives the focus to the size when the last key it can only remove goes', () => {
    addCatalogKey(['PageSpec'], 'shade', { ...SHADE, 'x-shojiku-capability': 'page.shade' });
    open('{ size: A4, shade: dark }', []);
    press('More settings (1 set)');
    press('Clear shade');
    expect(doc()).toBe(text('{ size: A4 }'));
    expect(screen.queryByText('More settings')).toBeNull();
    expect(document.activeElement).toBe(select('Size'));
  });

  it('writes the orientation picked, the engine’s own too, and × removes it', () => {
    open('{ size: A4 }');
    expect(optionsOf('Orientation')).toEqual(['Portrait (not set)', 'Portrait', 'Landscape']);
    pick('Orientation', 'landscape');
    expect(doc()).toBe(text('{ size: A4, orientation: landscape }'));
    expect(screen.getByText('297 × 210 mm')).toBeTruthy();
    pick('Orientation', 'portrait');
    expect(doc()).toBe(text('{ size: A4, orientation: portrait }'));
    expect(screen.getByText('210 × 297 mm')).toBeTruthy();
    press('Clear Orientation');
    expect(doc()).toBe(text('{ size: A4 }'));
    expect(document.activeElement).toBe(select('Orientation'));
    press('undo');
    expect(doc()).toBe(text('{ size: A4, orientation: portrait }'));
  });

  it('follows the engine to an orientation of its own', () => {
    releaseCatalog(shapeKey('PageSpec', 'orientation'), 'x-shojiku-initial', 'landscape');
    open('{ size: A4 }');
    expect(optionsOf('Orientation')[0]).toBe('Landscape (not set)');
    expect(screen.getByText('297 × 210 mm')).toBeTruthy();
  });

  it.each([
    [undefined, `${text()}page:\n  orientation: landscape\n`],
    ['~', `page:\n  orientation: landscape\n${text()}`],
  ])('makes the page map of %s on the first write', (before, written) => {
    open(before);
    pick('Orientation', 'landscape');
    expect(doc()).toBe(written);
    press('Clear Orientation');
    expect(doc()).toBe(text());
    expect(select('Orientation').selectedOptions[0].textContent).toBe('Portrait (not set)');
  });

  it('takes an orientation beside a size it has no dimensions for', () => {
    open('{ size: A2 }');
    pick('Orientation', 'landscape');
    expect(doc()).toBe(text('{ size: A2, orientation: landscape }'));
  });

  it('has no orientation on a custom paper, where one that is set can only be removed', () => {
    const paper = '{ size: { w: 200, h: 300 } }';
    const { unmount } = open(paper);
    expect(screen.queryByText('Orientation')).toBeNull();
    unmount();
    open('{ size: { w: 200, h: 300 }, orientation: landscape }');
    expect(screen.queryByRole('combobox', { name: 'Orientation' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Orientation' }).textContent).toContain('Landscape');
    press('Clear Orientation');
    expect(doc()).toBe(text(paper));
    expect(screen.queryByText('Orientation')).toBeNull();
    expect(document.activeElement).toBe(select('Size'));
  });

  it('shows an orientation it does not know as it is spelled, and removes one it cannot show', () => {
    const { unmount } = open('{ orientation: diagonal }');
    expect(select('Orientation').value).toBe('diagonal');
    unmount();
    open('{ size: A4, orientation: [ landscape ] }');
    expect(screen.getByText(UNSHOWN)).toBeTruthy();
    press('Clear Orientation');
    expect(doc()).toBe(text('{ size: A4 }'));
  });

  it('has no row where the page is no map', () => {
    open('A4');
    expect(screen.queryByText('Orientation')).toBeNull();
    expect(screen.queryByText('More settings')).toBeNull();
  });
});
