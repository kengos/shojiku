// The sectioned decoration tab of every non-table item, driven through
// PropertyPanel over a REAL editor — so an assertion reads what the file
// becomes, not an `apply()` payload. Covers which sections and controls each
// type is offered (only where the engine honours the key), each control's
// write, the capability gates, and the closed-section summaries.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { swatchLabel } from '../testkit/swatchLabel';
import { unitHintsFor } from '../testkit/unitHint';
import { engineStyleDefaults } from './engineDefaults';
import { PropertyPanel } from './PropertyPanel';

const P = 'sections.body.items[0]';

function doc(item: string, extra = ''): string {
  return `${extra}sections:
  body:
    type: flow
    items:
      - ${item}
`;
}

function Harness({
  text,
  capabilities,
  path = P,
  floor,
}: {
  text: string;
  capabilities?: readonly string[];
  path?: string;
  floor?: Readonly<Record<string, unknown>>;
}) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path={path} capabilities={capabilities} floor={floor} />
      <pre data-testid="doc">{editor.text}</pre>
      <output data-testid="revision">{editor.revision}</output>
    </I18nProvider>
  );
}

function open(
  text: string,
  capabilities?: readonly string[],
  floor?: Readonly<Record<string, unknown>>,
) {
  render(<Harness text={text} capabilities={capabilities} floor={floor} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
}

const file = () => screen.getByTestId('doc').textContent ?? '';
/** The editor's revision — a same-value write leaves the TEXT identical (the
 * number node keeps its authored digits) but still costs an undo step. */
const revision = () => screen.getByTestId('revision').textContent;
/** The section toggles' titles, in order (a toggle is the heading's button,
 * carrying `aria-expanded`; its name is the title alone). */
const sectionTitles = () =>
  screen
    .getAllByRole('button')
    .filter((b) => b.hasAttribute('aria-expanded') && b.parentElement?.tagName === 'H3')
    .map((b) => b.querySelector('span')?.textContent);
const openSection = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const commit = (label: string, value: string) => {
  // By role: a section whose one field shares its title (Opacity) would make a
  // by-label query match the section's toggle too.
  const field = screen.getByRole('textbox', { name: label });
  fireEvent.change(field, { target: { value } });
  fireEvent.blur(field);
};

describe('an unset opacity', () => {
  const RECT = '{ type: rect, box: { w: 10, h: 10 }';
  const opacity = () => screen.getByRole('textbox', { name: 'Opacity' }) as HTMLInputElement;

  it('shows the value of a named style as its placeholder, and only where it comes from', () => {
    open(doc(`${RECT}, styleNames: [s] }`, 'styles:\n  s: { opacity: 0.5 }\n'));
    openSection('Opacity');
    expect([opacity().value, opacity().placeholder]).toEqual(['', '50']);
    expect(screen.getByText('From style "s"')).toBeTruthy();
    expect(screen.queryByText(/Effective/)).toBeNull();
  });

  it('shows the value the engine starts at, and nothing under it', () => {
    open(doc(`${RECT} }`));
    openSection('Opacity');
    expect([opacity().value, opacity().placeholder]).toEqual(['', '100']);
    expect(screen.queryByText(/From|Inherited|Not set$/, { selector: 'p, p *' })).toBeNull();
  });
});

describe('which sections a type gets', () => {
  it('gives text every section, the text one open first', () => {
    open(doc('{ type: text, text: hi }'));
    expect(sectionTitles()).toEqual([
      'Text',
      'Vertical text & line breaks',
      'Overflow',
      'Fill and border',
      'Opacity',
      'Styles',
    ]);
    expect(screen.getByLabelText('Font size')).not.toBeNull();
    expect(screen.queryByLabelText('Background')).toBeNull();
  });

  it('gives a page number the same text set as a text item', () => {
    open(doc('{ type: page_number }'));
    expect(sectionTitles()).toEqual([
      'Text',
      'Vertical text & line breaks',
      'Overflow',
      'Fill and border',
      'Opacity',
      'Styles',
    ]);
    expect(screen.getByLabelText('Vertical alignment')).not.toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Strikethrough' })).not.toBeNull();
  });

  it('gives a list its text, but no vertical alignment or overflow (entries ignore both)', () => {
    open(doc('{ type: list, data: { key: rows } }'));
    fireEvent.click(screen.getByRole('button', { name: 'About Text' }));
    expect(screen.getByText(/drawn on one line/)).not.toBeNull();
    expect(sectionTitles()).toEqual([
      'Text',
      'Vertical text & line breaks',
      'Fill and border',
      'Opacity',
      'Styles',
    ]);
    expect(screen.getByLabelText('Letter spacing')).not.toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Strikethrough' })).not.toBeNull();
    expect(screen.queryByLabelText('Vertical alignment')).toBeNull();
  });

  it('gives a container the inherited text keys, explained, and its own overflow', () => {
    open(doc('{ type: container, items: [] }'));
    expect(sectionTitles()).toEqual([
      'Text',
      'Vertical text & line breaks',
      'Overflow',
      'Fill and border',
      'Opacity',
      'Styles',
    ]);
    openSection('Text');
    expect(screen.getByLabelText('Letter spacing')).not.toBeNull();
    // Not inherited, so nothing inside would ever draw them.
    expect(screen.queryByRole('checkbox', { name: 'Strikethrough' })).toBeNull();
    expect(screen.queryByLabelText('Vertical alignment')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'About Text' }));
    expect(screen.getByText(/shows no text of its own/)).not.toBeNull();
    openSection('Overflow');
    expect(screen.getByLabelText('Content overflow')).not.toBeNull();
  });

  it('writes the color and the line height of what a container holds', () => {
    open(doc('{ type: container, items: [] }'));
    openSection('Text');
    fireEvent.click(screen.getByRole('button', { name: 'Color' }));
    fireEvent.click(screen.getByRole('menuitem', { name: swatchLabel('#b91c1c') }));
    commit('Line height', '1.5');
    expect(file()).toContain('style: { color: "#b91c1c", lineHeight: 1.5 }');
  });

  it('gives a char_grid its glyph keys, a fill without the border cluster, and opacity', () => {
    open(doc('{ type: char_grid, grid: { charsPerLine: 20, lines: 10 } }'));
    expect(sectionTitles()).toEqual(['Text', 'Fill', 'Opacity', 'Styles']);
    expect(screen.getByLabelText('Font family')).not.toBeNull();
    expect(screen.getByLabelText('Font size')).not.toBeNull();
    expect(screen.getByLabelText('Text alignment')).not.toBeNull();
    expect(screen.queryByLabelText('Line height')).toBeNull();
    expect(screen.queryByLabelText('Letter spacing')).toBeNull();
    // Only a length has ▲▼.
    expect(screen.getAllByRole('button', { name: /^Increase / })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'About Text' }));
    expect(screen.getByText(/Leave the size blank to match the cell size/)).not.toBeNull();
    openSection('Fill');
    expect(screen.getByRole('button', { name: 'Background' })).not.toBeNull();
    expect(screen.queryByText('Border')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Background' }));
    fireEvent.click(screen.getByRole('menuitem', { name: swatchLabel('#b91c1c') }));
    expect(file()).toContain('style: { backgroundColor: "#b91c1c" }');
    // The section's `?` names the grid section and tab by their own labels.
    fireEvent.click(screen.getByRole('button', { name: 'About Fill' }));
    expect(screen.getByText(/set in Manuscript grid on the Layout tab/)).not.toBeNull();
  });

  it('opens a container on its fill, not on the text it only hands down', () => {
    open(doc('{ type: container, items: [] }'));
    expect(screen.getByRole('button', { name: 'Background' })).not.toBeNull();
    expect(screen.queryByLabelText('Font size')).toBeNull();
  });

  it('opens a rect on its fill, with opacity and no text', () => {
    open(doc('{ type: rect, box: { w: 10, h: 10 } }'));
    expect(sectionTitles()).toEqual(['Fill and border', 'Opacity', 'Styles']);
    expect(screen.getByRole('button', { name: 'Background' })).not.toBeNull();
  });

  it('gives a line its own stroke, then the opacity a rect has', () => {
    open(doc('{ type: line, from: { x: 0, y: 0 }, to: { x: 10, y: 0 } }'));
    expect(sectionTitles()).toEqual(['Line', 'Opacity']);
    // The stroke is what a line draws itself: the generic sentence, not the
    // fill-and-border-only one a QR code and a container carry.
    fireEvent.click(screen.getByRole('button', { name: 'About Opacity' }));
    expect(screen.getByText(/Applies to what this item draws itself/)).not.toBeNull();
    expect(screen.queryByText(/only to this item's own fill and border/)).toBeNull();
  });

  it('withholds a line’s opacity against an engine without it', () => {
    open(doc('{ type: line, from: { x: 0, y: 0 }, to: { x: 10, y: 0 } }'), ['line.style']);
    expect(sectionTitles()).toEqual(['Line']);
  });

  it('gives a form mark its one outline, not a box’s border', () => {
    open(doc('{ type: checkbox, box: { w: 10, h: 10 } }'));
    expect(sectionTitles()).toEqual(['Fill and border', 'Opacity', 'Styles']);
    expect(screen.getByLabelText('Border width')).not.toBeNull();
    expect(screen.queryByText('Border')).toBeNull();
  });

  it('says a QR code’s opacity reaches its fill and border only', () => {
    open(doc('{ type: qr_code, text: q }'));
    fireEvent.click(screen.getByRole('button', { name: 'About Opacity' }));
    expect(screen.getByText(/only to this item's own fill and border/)).not.toBeNull();
  });

  it('withholds every gated control against an engine that lacks it', () => {
    open(doc('{ type: text, text: hi }'), []);
    expect(sectionTitles()).toEqual(['Text', 'Styles']);
    expect(screen.queryByLabelText('Letter spacing')).toBeNull();
    expect(screen.queryByLabelText('Vertical alignment')).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Strikethrough' })).toBeNull();
  });

  it('keeps the border editor when only the fill is withheld', () => {
    open(doc('{ type: container, items: [] }'), ['style.border']);
    expect(screen.queryByRole('button', { name: 'Background' })).toBeNull();
    expect(screen.getByText('Border')).not.toBeNull();
  });

  it('withholds an image’s opacity without the image capability', () => {
    open(doc('{ type: image, src: a.png }'), ['style.opacity', 'style.backgroundColor']);
    expect(sectionTitles()).not.toContain('Opacity');
  });

  it('offers an image’s opacity with it', () => {
    open(doc('{ type: image, src: a.png }'), ['style.opacity', 'image.opacity']);
    expect(sectionTitles()).toContain('Opacity');
  });
});

describe('the text-look controls write the item’s own style', () => {
  it('authors letter spacing, steps it by half a point, and refuses a percentage', () => {
    open(doc('{ type: text, text: hi }'));
    commit('Letter spacing', '10%');
    expect(file()).not.toContain('letterSpacing');
    commit('Letter spacing', '0.1em');
    expect(file()).toContain('letterSpacing: 0.1em');
    commit('Letter spacing', '1');
    fireEvent.click(screen.getByRole('button', { name: 'Increase Letter spacing' }));
    expect(file()).toContain('letterSpacing: 1.5');
    commit('Letter spacing', '');
    expect(file()).not.toContain('letterSpacing');
  });

  it('ticks underline and strikethrough together, and each off again', () => {
    open(doc('{ type: text, text: hi }'));
    const box = (name: string) => screen.getByRole('checkbox', { name }) as HTMLInputElement;
    fireEvent.click(box('Underline'));
    expect(file()).toContain('textDecoration: underline');
    fireEvent.click(box('Strikethrough'));
    expect(file()).toContain('textDecoration: underline line_through');
    expect(box('Underline').checked && box('Strikethrough').checked).toBe(true);
    fireEvent.click(box('Underline'));
    expect(file()).toContain('textDecoration: line_through');
    fireEvent.click(box('Strikethrough'));
    expect(file()).not.toContain('textDecoration');
  });

  it('keeps the two lines exclusive against an engine that takes one at a time', () => {
    open(doc('{ type: text, text: hi, style: { textDecoration: underline } }'), [
      'style.textDecoration',
    ]);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Strikethrough' }));
    expect(file()).toContain('textDecoration: line_through');
    expect(file()).not.toContain('underline');
  });

  it('switches off a line a named style supplies by writing none', () => {
    open(
      doc(
        '{ type: text, text: hi, styleNames: [link] }',
        'styles:\n  link: { textDecoration: underline }\n',
      ),
    );
    const underline = screen.getByRole('checkbox', { name: 'Underline' }) as HTMLInputElement;
    expect(underline.checked).toBe(true);
    expect(screen.getByText('From style "link"')).not.toBeNull();
    fireEvent.click(underline);
    expect(file()).toContain('textDecoration: none');
  });

  it('picks a vertical alignment and clears it', () => {
    open(doc('{ type: text, text: hi }'));
    fireEvent.change(screen.getByLabelText('Vertical alignment'), { target: { value: 'middle' } });
    expect(file()).toContain('verticalAlign: middle');
    fireEvent.change(screen.getByLabelText('Vertical alignment'), { target: { value: '' } });
    expect(file()).not.toContain('verticalAlign');
  });

  it('shows an authored value outside the list as itself, not as unset', () => {
    open(doc('{ type: text, text: hi, style: { verticalAlign: baseline } }'));
    const select = screen.getByLabelText('Vertical alignment') as HTMLSelectElement;
    expect(select.value).toBe('baseline');
    expect(within(select).getByRole('option', { name: 'baseline' })).not.toBeNull();
  });

  it('shows letter spacing inherited from a container, with where it came from', () => {
    render(
      <Harness
        text={`sections:
  body:
    type: flow
    items:
      - type: container
        style: { letterSpacing: 2 }
        items:
          - { type: text, text: hi }
`}
        path="sections.body.items[0].items[0]"
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
    // The item has no value of its own; what the page uses is the placeholder.
    expect((screen.getByLabelText('Letter spacing') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Letter spacing') as HTMLInputElement).placeholder).toBe('2');
    expect(screen.getAllByText('Inherited from the level above').length).toBeGreaterThan(0);
  });
});

describe('a table\u2019s letter spacing', () => {
  it.each([
    [['table.style', 'style.letterSpacing'], 1],
    [['table.style'], 0],
  ])('is there on an engine with %j: %d', (capabilities, count) => {
    open(doc('{ type: table, data: { key: rows }, columns: [] }'), capabilities);
    fireEvent.click(screen.getByRole('button', { name: 'Text (whole table)' }));
    expect(screen.queryAllByRole('textbox', { name: 'Letter spacing' })).toHaveLength(count);
  });

  it('leaves an alignment the engine does not have out of the closed section', () => {
    const style = '{ fontSize: 12, verticalAlign: middle }';
    const table = `{ type: table, data: { key: rows }, columns: [], style: ${style} }`;
    open(doc(table), ['table.style']);
    expect(screen.getByText('12pt')).not.toBeNull();
  });

  it('sets the letter spacing every cell inherits from the table text section', () => {
    open(doc('{ type: table, data: { key: rows }, columns: [] }'));
    fireEvent.click(screen.getByRole('button', { name: 'Text (whole table)' }));
    const field = screen.getByRole('textbox', { name: 'Letter spacing' });
    fireEvent.change(field, { target: { value: '1' } });
    fireEvent.blur(field);
    expect(file()).toContain('letterSpacing: 1');
    // The closed summary says so.
    fireEvent.click(screen.getByRole('button', { name: 'Text (whole table)' }));
    expect(screen.getByText('Letter spacing 1pt')).not.toBeNull();
    // It takes no `%`, so its hint is not the one of the other lengths.
    fireEvent.click(screen.getByRole('button', { name: 'Text (whole table)' }));
    expect(screen.getByText('mm, em too; no %')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Text (whole table)' }));
    // A table draws no decoration line or vertical alignment of its own here.
    fireEvent.click(screen.getByRole('button', { name: 'Text (whole table)' }));
    expect(screen.queryByRole('checkbox', { name: 'Underline' })).toBeNull();
  });
});

describe('overflow', () => {
  it('picks how text that does not fit behaves, with clip behind its capability', () => {
    open(doc('{ type: text, text: hi }'));
    openSection('Overflow');
    const select = screen.getByLabelText('Text overflow') as HTMLSelectElement;
    expect(within(select).getByRole('option', { name: 'Cut off at the edge' })).not.toBeNull();
    fireEvent.change(select, { target: { value: 'ellipsis' } });
    expect(file()).toContain('textOverflow: ellipsis');
  });

  it('offers no clip against an engine without it', () => {
    open(doc('{ type: text, text: hi }'), ['style.textOverflow']);
    openSection('Overflow');
    const select = screen.getByLabelText('Text overflow');
    expect(within(select).queryByRole('option', { name: 'Cut off at the edge' })).toBeNull();
  });

  it('hides a container’s outside content', () => {
    open(doc('{ type: container, items: [] }'));
    openSection('Overflow');
    fireEvent.change(screen.getByLabelText('Content overflow'), {
      target: { value: 'hidden' },
    });
    expect(file()).toContain('overflow: hidden');
    openSection('Overflow');
    const toggle = screen.getByRole('button', { name: 'Overflow' });
    expect(toggle.querySelectorAll('span')[1]?.textContent).toBe('Cut off at the edge');
    fireEvent.click(screen.getByRole('button', { name: 'About Overflow' }));
    expect(screen.getByText(/stick out of the container are cut off/)).not.toBeNull();
  });

  it('says which named style hides what sticks out of a container', () => {
    const styles = 'styles:\n  cut: { overflow: hidden }\n';
    open(doc('{ type: container, styleNames: [ cut ], items: [] }', styles));
    openSection('Overflow');
    expect(screen.getByText(/^From style "cut"/)).not.toBeNull();
  });
});

describe('opacity', () => {
  it('authors the alpha from a percentage and steps it by ten', () => {
    open(doc('{ type: rect, box: { w: 10, h: 10 } }'));
    openSection('Opacity');
    commit('Opacity', '40');
    expect(file()).toContain('opacity: 0.4');
    expect((screen.getByRole('textbox', { name: 'Opacity' }) as HTMLInputElement).value).toBe('40');
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Opacity' }));
    expect(file()).toContain('opacity: 0.3');
  });

  it('writes nothing when the shown value is only tabbed through', () => {
    const text = doc('{ type: rect, box: { w: 10, h: 10 }, style: { opacity: 0.333 } }');
    open(text);
    openSection('Opacity');
    const before = file();
    fireEvent.blur(screen.getByRole('textbox', { name: 'Opacity' }));
    commit('Opacity', '33.3');
    expect(file()).toBe(before);
  });

  it('steps down from fully opaque when unset', () => {
    open(doc('{ type: rect, box: { w: 10, h: 10 } }'));
    openSection('Opacity');
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Opacity' }));
    expect(file()).toContain('opacity: 0.9');
  });

  it('names a named style as the source of an opacity it did not author', () => {
    open(
      doc(
        '{ type: rect, box: { w: 10, h: 10 }, styleNames: [faint] }',
        'styles:\n  faint: { opacity: 0.5 }\n',
      ),
    );
    openSection('Opacity');
    expect(screen.getByText('From style "faint"')).not.toBeNull();
  });
});

describe('a line’s opacity', () => {
  const LINE = 'type: line, from: { x: 0, y: 0 }, to: { x: 10, y: 0 }';
  const field = () => screen.getByRole('textbox', { name: 'Opacity' }) as HTMLInputElement;

  function openAt(text: string, path: string) {
    render(<Harness text={text} path={path} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
  }

  it('writes the alpha into the line’s own style beside its stroke keys', () => {
    open(doc(`{ ${LINE}, style: { width: 2, color: "#ff0000" } }`));
    openSection('Opacity');
    commit('Opacity', '40');
    expect(file()).toContain('style: { width: 2, color: "#ff0000", opacity: 0.4 }');
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Opacity' }));
    expect(file()).toContain('style: { width: 2, color: "#ff0000", opacity: 0.3 }');
  });

  it('reads an authored alpha as a percentage, closed and open', () => {
    open(doc(`{ ${LINE}, style: { opacity: 0.5 } }`));
    expect(screen.getByText('50%')).not.toBeNull();
    openSection('Opacity');
    expect(field().value).toBe('50');
  });

  it('writes nothing when the entry only restates the authored alpha', () => {
    // `50%` is a different TEXT from the shown 50, so the field passes it on;
    // only the op's own same-value refusal keeps it from becoming an edit.
    open(doc(`{ ${LINE}, style: { opacity: 0.5 } }`));
    openSection('Opacity');
    const before = revision();
    fireEvent.blur(field());
    commit('Opacity', '50%');
    expect(revision()).toBe(before);
    expect(file()).toContain('style: { opacity: 0.5 }');
  });

  it('drops the whole style map when the alpha was its only key', () => {
    open(doc(`{ ${LINE}, style: { opacity: 0.5 } }`));
    openSection('Opacity');
    commit('Opacity', '');
    expect(file()).toContain('type: line');
    expect(file()).not.toContain('style');
  });

  it('removes only the alpha when the stroke keys stay', () => {
    open(doc(`{ ${LINE}, style: { width: 2, opacity: 0.5 } }`));
    openSection('Opacity');
    commit('Opacity', '');
    expect(file()).toContain('style: { width: 2 }');
  });

  it('keeps the alpha through a stroke edit', () => {
    open(doc(`{ ${LINE}, style: { opacity: 0.5 } }`));
    commit('Line width', '3');
    expect(file()).toContain('style: { opacity: 0.5, width: 3 }');
  });

  it('shows no default alpha: defaults.style never reaches a line', () => {
    open(doc(`{ ${LINE} }`, 'defaults:\n  style: { opacity: 0.2 }\n'));
    // Closed, the summary would name it; open, the origin line would.
    const toggle = screen.getByRole('button', { name: 'Opacity' });
    const summary = document.getElementById(toggle.getAttribute('aria-describedby') ?? '');
    expect(summary?.textContent).toBe('Not set');
    openSection('Opacity');
    expect(field().value).toBe('');
    expect(screen.queryByText('20%')).toBeNull();
  });

  it('shows no inherited alpha: a container’s opacity never reaches its line', () => {
    openAt(
      doc(
        `type: container\n        style: { opacity: 0.2 }\n        items:\n          - { ${LINE} }`,
      ),
      'sections.body.items[0].items[0]',
    );
    openSection('Opacity');
    expect(field().value).toBe('');
    expect(screen.queryByText('20%')).toBeNull();
  });

  it('reads a hostile line with a list for its style as unset', () => {
    open(doc(`{ ${LINE}, style: [a] }`));
    openSection('Opacity');
    expect(field().value).toBe('');
  });

  it('says of a map for the alpha that it cannot be shown', () => {
    open(doc(`{ ${LINE}, style: { opacity: { a: 1 } } }`));
    openSection('Opacity');
    expect(screen.queryByRole('textbox', { name: 'Opacity' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Clear Opacity' }));
    expect(field().value).toBe('');
  });
});

describe('closed-section summaries', () => {
  it('says what each closed section is set to', () => {
    open(
      doc(
        '{ type: text, text: hi, style: { textOverflow: shrink, opacity: 0.5, backgroundColor: "#eeeeee", borderWidth: 1 } }',
      ),
    );
    expect(screen.getByText('Shrink to fit')).not.toBeNull();
    expect(screen.getByText('50%')).not.toBeNull();
    expect(screen.getByText('Fill #eeeeee · Border on')).not.toBeNull();
  });

  it('names the new text keys in the closed text section', () => {
    render(
      <Harness
        text={doc(
          '{ type: text, text: hi, style: { letterSpacing: 2, textDecoration: underline, verticalAlign: middle } }',
        )}
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
    expect(screen.getByText('Middle · Letter spacing 2pt · Underline')).not.toBeNull();
  });

  it('says not set when nothing is authored', () => {
    open(doc('{ type: text, text: hi }'));
    expect(screen.getAllByText('Not set').length).toBeGreaterThanOrEqual(3);
  });
});

it('names the units of a char_grid’s size', () => {
  open(doc('{ type: char_grid, grid: { charsPerLine: 20, lines: 10 }, style: { fontSize: 9 } }'));
  expect(unitHintsFor('Font size').length).toBeGreaterThan(0);
});

it('names a char_grid’s fill while closed, and can only remove it on an engine without it', () => {
  const grid = 'grid: { charsPerLine: 20, lines: 10 }';
  const item = doc(`{ type: char_grid, ${grid}, style: { backgroundColor: '#b91c1c' } }`);
  open(item);
  expect(screen.getByRole('button', { name: /^Fill/ }).textContent).toContain('#b91c1c');
  cleanup();
  open(item, ['char_grid', 'style.backgroundColor']);
  expect(screen.getByRole('button', { name: /^Fill/ })).not.toBeNull();
  cleanup();
  open(item, ['char_grid']);
  openSection('Fill');
  fireEvent.click(screen.getByRole('button', { name: 'Clear Background' }));
  expect(screen.queryByRole('button', { name: /^Fill/ })).toBeNull();
});

describe('a char_grid’s own alignment', () => {
  const GRID = '{ type: char_grid, grid: { charsPerLine: 20, lines: 10 } }';
  const alignment = () => screen.getByRole('combobox', { name: 'Text alignment' });
  /** What the unset row of a select reads. */
  const unsetRow = (name: string) =>
    (screen.getByRole('combobox', { name }) as HTMLSelectElement).options[0].textContent;
  const optionLabels = () =>
    [...(alignment() as HTMLSelectElement).options].map((o) => o.textContent);

  it('is withheld against an engine without char_grid.textAlign', () => {
    open(doc(GRID), ['char_grid', 'style.opacity']);
    expect(screen.getByLabelText('Font size')).not.toBeNull();
    expect(screen.queryByLabelText('Text alignment')).toBeNull();
  });

  it('names the line’s start and end as top and bottom when the grid is vertical', () => {
    open(
      doc('{ type: char_grid, writingMode: vertical_rl, grid: { charsPerLine: 20, lines: 10 } }'),
      undefined,
      engineStyleDefaults(),
    );
    expect(optionLabels()).toEqual(expect.arrayContaining(['Top', 'Middle', 'Bottom']));
    expect(optionLabels()).not.toContain('Left');
    // Unset, no source: the engine starts a grid at the start of its line.
    expect(unsetRow('Text alignment')).toBe('Top (not set)');
    expect(alignment().getAttribute('aria-describedby')).toBeNull();
    fireEvent.change(alignment(), { target: { value: 'right' } });
    expect(file()).toContain('textAlign: right');
  });

  it('keeps left and right for a horizontal grid', () => {
    open(doc(GRID));
    expect(optionLabels()).toEqual(expect.arrayContaining(['Left', 'Center', 'Right']));
  });

  it('shows neither an inherited alignment nor an inherited size, which the grid ignores', () => {
    open(
      doc(GRID, 'defaults:\n  style: { textAlign: center, fontSize: 14 }\n'),
      undefined,
      engineStyleDefaults(),
    );
    // The alignment falls to the engine's start of the line, not the document's
    // centre; the size shows nothing at all, since the cell decides it.
    expect(unsetRow('Text alignment')).toBe('Left (not set)');
    expect((screen.getByLabelText('Font size') as HTMLInputElement).placeholder).toBe('');
    expect(screen.queryByText('From document defaults')).toBeNull();
    // The keys the grid does inherit still show the value they fall to.
    expect(unsetRow('Weight')).toBe('Regular (not set)');
  });
});

describe('an unset row names its value as the options do', () => {
  it('reads a named style’s vertical alignment in words, not the wire spelling', () => {
    open(
      doc(
        '{ type: text, text: hi, styleNames: [box] }',
        'styles:\n  box: { verticalAlign: middle, fontWeight: bold }\n',
      ),
    );
    expect(screen.getByRole('option', { name: 'Middle (not set)' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Bold (not set)' })).toBeTruthy();
    expect(screen.queryByText(/^(middle|bold) /)).toBeNull();
  });
});
