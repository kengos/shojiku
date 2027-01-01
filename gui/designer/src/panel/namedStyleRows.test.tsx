// The fields of a named style as rows of the key catalog, driven through the list of
// styles and its form over a REAL editor: which rows there are and in what order, what
// each shows, what an entry leaves in the document once it is saved, and what a value the
// form cannot edit looks like.

import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { buildStyleUsage } from '../styles/usage';
import { addCatalogKey, restoreCatalog } from '../testkit/catalogRelease';
import { rowNames } from '../testkit/rowPlaces';
import { swatchLabel } from '../testkit/swatchLabel';
import { StylesManager } from './StylesManager';

afterEach(restoreCatalog);

function Harness({
  text,
  capabilities,
}: {
  readonly text: string;
  readonly capabilities?: readonly string[];
}) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <StylesManager
        controller={editor}
        fontFamilies={['gf-lato', 'gf-kanit']}
        capabilities={capabilities}
        usage={buildStyleUsage(editor.text)}
      />
      <button type="button" onClick={editor.undo}>
        undo
      </button>
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

const BODY = 'sections:\n  body: { type: flow, items: [] }\n';
const UNSHOWN = "This setting has a value that can't be shown or changed here.";
const NO_EFFECT = 'This setting has no effect here.';

/** A document whose one style `s` sets `style`, a line for each. */
const styled = (...style: string[]) =>
  `styles:\n  s:\n${['# kept', ...style].map((line) => `    ${line}\n`).join('')}${BODY}`;

const doc = () => screen.getByTestId('doc').textContent;
const dialog = () => screen.getByRole('dialog');
const press = (name: string | RegExp) =>
  fireEvent.click(within(dialog()).getByRole('button', { name }));
const input = (name: string) => within(dialog()).getByLabelText<HTMLInputElement>(name);
const type = (name: string, value: string) => fireEvent.blur(input(name), { target: { value } });
const pick = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });
/** All that the row of a key says. */
const row = (name: string) =>
  [...dialog().querySelectorAll('[data-field-row]')].find((el) => el.textContent?.startsWith(name))
    ?.textContent;
const undo = () => fireEvent.click(screen.getByText('undo'));

/** What opens the form of the first style. */
const face = () =>
  within(screen.getAllByRole('listitem')[0])
    .getAllByRole('button')
    .filter((el) => el.getAttribute('aria-haspopup') === null)[0];

/** Opens the form of the style `s`. */
function open(text: string, capabilities?: readonly string[]): void {
  render(<Harness text={text} capabilities={capabilities} />);
  fireEvent.click(face());
}

describe('the fields of a named style', () => {
  const MAIN = [
    'Font size',
    'Font family',
    'Weight',
    'Style',
    'Text alignment',
    'Line height',
    'Color',
    'Background',
  ];

  it('are a row each, and every other setting is in More settings', () => {
    open(styled());
    expect(rowNames(dialog())).toEqual(MAIN);
    press('More settings');
    expect(rowNames(dialog())).toEqual([
      ...MAIN,
      'Letter spacing',
      'Underline & strikethrough',
      'Vertical alignment',
      'Writing direction',
      'Character orientation',
      'Horizontal in vertical',
      'Line-break rules',
      'Punctuation spacing',
      'Hanging punctuation',
      'Text overflow',
      'Content overflow',
      'Border width',
      'Border type',
      'Border color',
      'Corner radius',
      'Opacity',
    ]);
  });

  it('show nothing of a setting the style does not have', () => {
    open(styled());
    const before = doc();
    for (const name of ['Font size', 'Font family', 'Line height']) {
      expect([input(name).value, input(name).placeholder]).toEqual(['', '']);
    }
    for (const name of ['Weight', 'Style', 'Text alignment']) {
      expect(within(dialog()).getByLabelText<HTMLSelectElement>(name).options[0].text).toBe(
        '(default)',
      );
    }
    expect(within(dialog()).queryAllByRole('button', { name: /^Clear/ })).toEqual([]);
    press('Save');
    expect(doc()).toBe(before);
  });

  it('suggest the fonts of the app, and take any other', () => {
    open(styled());
    expect([...(input('Font family').list?.options ?? [])].map(({ value }) => value)).toEqual([
      'gf-lato',
      'gf-kanit',
    ]);
    type('Font family', 'my-font');
    press('Save');
    expect(doc()).toBe(styled('fontFamily: my-font'));
  });

  it('write what was changed once the form is saved, in one undo step', () => {
    const before = styled('fontSize: 9', 'textAlign: center', 'color: "#cc0000"');
    open(before);
    type('Font size', '4mm');
    press('Increase Line height');
    pick('Weight', 'bold');
    press('Background');
    fireEvent.click(screen.getByRole('menuitem', { name: swatchLabel('#b91c1c') }));
    press('Clear Text alignment');
    expect(doc()).toBe(before);
    press('Save');
    expect(doc()).toBe(
      styled(
        'fontSize: 4mm',
        'color: "#cc0000"',
        'lineHeight: 1.5',
        'fontWeight: bold',
        'backgroundColor: "#b91c1c"',
      ),
    );
    undo();
    expect(doc()).toBe(before);
  });

  it.each([
    ['Font size', 'fontSize: 9', ['abc', '0', '-1', '1001', '-5%', 'auto']],
    ['Line height', 'lineHeight: 1.5', ['abc', '0', '-1', '1001', '4mm']],
  ])('refuse a %s that the engine does not take', (name, line, refused) => {
    open(styled(line));
    const { value } = input(name);
    for (const entry of refused) {
      type(name, entry);
      expect(input(name).value).toBe(value);
    }
    press('Save');
    expect(doc()).toBe(styled(line));
  });

  it('keep the decimals of a size that is stepped', () => {
    open(styled('fontSize: 4.0625'));
    press('Increase Font size');
    press('Save');
    expect(doc()).toBe(styled('fontSize: 5.0625'));
  });

  it('move the focus to the field of the value × removes', () => {
    open(styled('fontSize: 9'));
    press('Clear Font size');
    expect(input('Font size').value).toBe('');
    expect(document.activeElement).toBe(input('Font size'));
    press('Cancel');
    expect(doc()).toBe(styled('fontSize: 9'));
  });

  it('can all be removed: the style stays in its place, with its comment', () => {
    const file = (style: string) =>
      `styles:\n  # of the notes\n  s:${style}\n  t:\n    color: "#ff0000"\n${BODY}`;
    open(file('\n    fontSize: 9'));
    press('Clear Font size');
    press('Save');
    expect(doc()).toBe(file(' {}'));
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    undo();
    expect(doc()).toBe(file('\n    fontSize: 9'));
    fireEvent.click(face());
    press('Clear Font size');
    pick('Weight', 'bold');
    press('Save');
    expect(doc()).toBe(file('\n    fontWeight: bold'));
  });

  it('say what the corner radius does, and nothing of what an opacity fades', () => {
    open(styled());
    press('More settings');
    expect(dialog().querySelectorAll('[data-row-help]')).toHaveLength(1);
    press('Rounded corners');
    expect(screen.getByText(/^Rounds the corners/)).toBeTruthy();
  });

  it('say so of a value they cannot show, and × removes it', () => {
    const lines = ['fontSize: -5', 'fontWeight: [ bold ]', 'lineHeight: 2000', 'color: red'];
    open(styled(...lines));
    for (const name of ['Font size', 'Weight', 'Line height', 'Color']) {
      expect(row(name)).toContain(UNSHOWN);
    }
    type('Font family', 'gf-lato');
    press('Save');
    expect(doc()).toBe(styled(...lines, 'fontFamily: gf-lato'));
  });

  it('remove a value they cannot show by its ×, and can then be filled in', () => {
    open(styled('fontSize: -5', 'color: red'));
    press('Clear Font size');
    press('Clear Color');
    type('Font size', '12');
    press('Save');
    expect(doc()).toBe(styled('fontSize: 12'));
  });

  it('show the look of the unsaved style in the preview', () => {
    open(styled('fontWeight: bold', 'color: "#cc0000"'));
    const chip = within(dialog()).getByText('s');
    expect([chip.style.fontWeight, chip.style.color]).toEqual(['bold', 'rgb(204, 0, 0)']);
    // On white paper, in a dark theme too.
    expect(chip.className).toContain('bg-[#fcfcfa]');
    press('Clear Weight');
    pick('Style', 'italic');
    expect([chip.style.fontWeight, chip.style.fontStyle]).toEqual(['', 'italic']);
  });

  it('have a row for a key the engine adds, which is written and removed like the others', () => {
    addCatalogKey(['Style'], 'textGlow', { enum: ['soft', 'hard'], type: 'string' });
    open(styled());
    press('More settings');
    expect(rowNames(dialog()).at(-1)).toBe('textGlow');
    pick('textGlow', 'hard');
    press('Save');
    expect(doc()).toBe(styled('textGlow: hard'));
  });
});

describe('the fields of a new style', () => {
  it('start without a name, and nothing is saved until there is one', () => {
    render(<Harness text={BODY} />);
    fireEvent.click(screen.getByText('New style'));
    expect(input('Style name').value).toBe('');
    press('Save');
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(doc()).toBe(BODY);
  });

  it('are written with its name, in one undo step', () => {
    render(<Harness text={BODY} />);
    fireEvent.click(screen.getByText('New style'));
    fireEvent.change(input('Style name'), { target: { value: 'note' } });
    pick('Style', 'italic');
    type('Font size', '0');
    type('Font size', '8');
    type('Line height', '2');
    type('Line height', '');
    press('Save');
    expect(doc()).toBe(`${BODY}styles:\n  note:\n    fontStyle: italic\n    fontSize: 8\n`);
    undo();
    expect(doc()).toBe(BODY);
  });
});

describe('the fields of a named style on an older engine', () => {
  it('are left out where the engine lacks the key, and a value in the file can be removed', () => {
    open(styled('fontWeight: bold', 'opacity: 0.5'), ['styles', 'style.fontStyle']);
    expect(rowNames(dialog())).toEqual([
      'Font size',
      'Font family',
      'Weight',
      'Style',
      'Text alignment',
      'Line height',
      'Color',
    ]);
    expect(row('Weight')).toBe(`WeightBoldClear Weight${NO_EFFECT}`);
    press('More settings (1 set)');
    expect(row('Opacity')).toBe(`Opacity50%Clear Opacity${NO_EFFECT}`);
    press('Clear Weight');
    expect(row('Weight')).toBeUndefined();
    press('Clear Opacity');
    press('Save');
    expect(doc()).toBe(styled('{}'));
  });

  it('can only be removed where the engine has no named styles', () => {
    open(styled('fontSize: 9'), []);
    expect(rowNames(dialog())).toEqual(['Font size']);
    expect(row('Font size')).toBe(`Font size9ptClear Font size${NO_EFFECT}`);
    press('Clear Font size');
    expect(rowNames(dialog())).toEqual([]);
    expect(document.activeElement).toBe(screen.getByLabelText(/^Style name/));
    press('Save');
    expect(doc()).toBe(styled('{}'));
  });
});
