// The default text style of the document (`defaults.style`) as rows of the key catalog,
// driven through the document settings over a REAL editor: which rows there are, what an
// unset one shows, the bytes an edit leaves, and what a value that cannot be edited there
// looks like.

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { addCatalogKey, releaseCatalog, restoreCatalog } from '../testkit/catalogRelease';
import { rowNames } from '../testkit/rowPlaces';
import { DocumentSettingsPage } from './DocumentSettingsPage';

afterEach(restoreCatalog);

function Settings({
  text,
  capabilities,
  defaultFontFamily,
}: {
  readonly text: string;
  readonly capabilities?: readonly string[];
  readonly defaultFontFamily?: string;
}) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <DocumentSettingsPage
        controller={editor}
        fontFamilies={['gf-lato', 'gf-kanit']}
        capabilities={capabilities}
        defaultFontFamily={defaultFontFamily}
        maxBytes={2_000_000}
        pages={[]}
        focus={{ section: 'defaults', nonce: 0 }}
        onClose={() => undefined}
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
const INTRO = /only what you change is written to the file/;
const HINT = 'Use 10.5pt';
const MAIN = [
  'Font size',
  'Font family',
  'Weight',
  'Style',
  'Text alignment',
  'Line height',
  'Color',
];

/** A document whose `defaults.style` has `style`, a line for each. */
const based = (...style: string[]) =>
  `defaults:\n  style:\n${style.map((line) => `    ${line}\n`).join('')}${BODY}`;

const doc = () => screen.getByTestId('doc').textContent;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const input = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const type = (name: string, value: string) => fireEvent.blur(input(name), { target: { value } });
const pick = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });
const clears = () => screen.queryAllByRole('button', { name: /^Clear/ });
/** All that the row of a key says. */
const row = (name: string) =>
  [...document.querySelectorAll('[data-field-row]')].find((el) => el.textContent?.startsWith(name))
    ?.textContent;
const open = (text: string, rest: Omit<Parameters<typeof Settings>[0], 'text'> = {}) =>
  render(<Settings text={text} {...rest} />);

describe('the default text style of the document', () => {
  it('has a row for each common setting, and the others in More settings', () => {
    open(BODY);
    expect(rowNames(document)).toEqual(MAIN);
    press('More settings');
    expect(rowNames(document)).toEqual([
      ...MAIN,
      'Letter spacing',
      'Writing direction',
      'Character orientation',
      'Horizontal in vertical',
      'Line-break rules',
      'Punctuation spacing',
      'Hanging punctuation',
    ]);
  });

  it('shows what the engine starts an unset setting at, in gray', () => {
    open(BODY, { defaultFontFamily: 'biz-udp-gothic' });
    const shown = ['Font size', 'Font family', 'Line height'].map((name) => [
      input(name).value,
      input(name).placeholder,
    ]);
    expect(shown).toEqual([
      ['', '10'],
      ['', 'biz-udp-gothic'],
      ['', '1.4'],
    ]);
    expect(clears()).toEqual([]);
    expect(doc()).toBe(BODY);
  });

  it('recommends a size in a sentence, whose button writes it', () => {
    open(BODY);
    expect(screen.getByRole('button', { name: HINT }).parentElement?.textContent).toBe(
      'Body text usually reads best a little larger than the engine fallback — around 10.5pt. Use 10.5pt',
    );
    press(HINT);
    expect(doc()).toBe(`${BODY}defaults:\n  style:\n    fontSize: 10.5\n`);
  });

  it('suggests the fonts of the app, and takes any other', () => {
    open(BODY);
    expect([...(input('Font family').list?.options ?? [])].map(({ value }) => value)).toEqual([
      'gf-lato',
      'gf-kanit',
    ]);
    type('Font family', 'my-font');
    expect(doc()).toBe(`${BODY}defaults:\n  style:\n    fontFamily: my-font\n`);
  });

  it('writes each edit at once, × removes it, and undo brings it back', () => {
    open(based('fontSize: 12'));
    press('Increase Line height');
    expect(doc()).toBe(based('fontSize: 12', 'lineHeight: 1.5'));
    pick('Weight', 'bold');
    press('Clear Font size');
    expect(doc()).toBe(based('lineHeight: 1.5', 'fontWeight: bold'));
    expect(document.activeElement).toBe(input('Font size'));
    press('undo');
    expect(doc()).toBe(based('fontSize: 12', 'lineHeight: 1.5', 'fontWeight: bold'));
  });

  it.each([
    ['Font size', 'fontSize: 9', ['abc', '0', '-1', '1001', '-5%', 'auto']],
    ['Line height', 'lineHeight: 1.5', ['abc', '0', '-1', '1001', '4mm']],
  ])('refuses a %s that the engine does not take', (name, line, refused) => {
    open(based(line));
    const { value } = input(name);
    for (const entry of refused) {
      type(name, entry);
      expect(input(name).value).toBe(value);
    }
    expect(doc()).toBe(based(line));
  });

  it('says so of a value it cannot show, and × removes it', () => {
    open(based('fontSize: -5', 'color: red'));
    expect(row('Font size')).toContain(UNSHOWN);
    expect(row('Color')).toContain(UNSHOWN);
    press('Clear Font size');
    expect(doc()).toBe(based('color: red'));
    type('Font size', '11');
    expect(doc()).toBe(based('color: red', 'fontSize: 11'));
  });

  it('shows a setting that is not handed down to the items, to be removed', () => {
    open(based('backgroundColor: "#ff0000"', 'opacity: 0.5', 'fontSize: 12'));
    expect(row('Background')).toBe(`Background#ff0000Clear Background${NO_EFFECT}`);
    press('More settings (1 set)');
    expect(row('Opacity')).toBe(`Opacity50%Clear Opacity${NO_EFFECT}`);
    press('Clear Background');
    press('Clear Opacity');
    expect(doc()).toBe(based('fontSize: 12'));
  });

  it('has a row for a key the engine adds', () => {
    addCatalogKey(['Style'], 'textGlow', { enum: ['soft', 'hard'], type: 'string' });
    const place = ['TemplateDefaults', 'properties', 'style'];
    releaseCatalog(place, 'x-shojiku-style-keys', ['fontSize', 'textGlow']);
    open(BODY);
    press('More settings');
    expect(rowNames(document)).toEqual(['Font size', 'textGlow']);
    pick('textGlow', 'hard');
    expect(doc()).toContain('defaults:\n  style:\n    textGlow: hard\n');
    press('Clear textGlow');
    expect(doc()).toBe(BODY);
  });

  it('shows nothing in the field of an added number that starts nowhere', () => {
    addCatalogKey(['Style'], 'textGlow', { type: 'number' });
    const place = ['TemplateDefaults', 'properties', 'style'];
    releaseCatalog(place, 'x-shojiku-style-keys', ['textGlow']);
    open(BODY);
    press('More settings');
    expect([input('textGlow').value, input('textGlow').placeholder]).toEqual(['', '']);
  });

  it.each(['defaults: { style: 12 }', 'defaults: 12'])(
    'has no fields where nothing can be written: %s',
    (defaults) => {
      open(`${defaults}\n${BODY}`);
      expect(rowNames(document)).toEqual([]);
      expect(screen.queryByText(INTRO)).toBeNull();
      expect(screen.queryByText(HINT)).toBeNull();
    },
  );
});

describe('the default text style on an older engine', () => {
  it('leaves out the settings the engine lacks, and one in the file can be removed', () => {
    open(based('fontWeight: bold'), { capabilities: ['template.defaults'] });
    expect(rowNames(document)).toEqual(MAIN.filter((name) => name !== 'Style'));
    expect(row('Weight')).toBe(`WeightBoldClear Weight${NO_EFFECT}`);
    press('Clear Weight');
    expect(rowNames(document)).not.toContain('Weight');
    expect(doc()).toBe(BODY);
  });

  it('shows what the file sets where the engine takes no defaults at all', () => {
    open(based('fontSize: 12'), { capabilities: [] });
    expect(rowNames(document)).toEqual(['Font size']);
    expect(row('Font size')).toBe(`Font size12ptClear Font size${NO_EFFECT}`);
    expect(screen.queryByText(INTRO)).toBeNull();
    expect(screen.queryByText(HINT)).toBeNull();
    // No row will be left, so the section itself takes the focus.
    const section = input('Clear Font size').closest('[tabindex="-1"]');
    press('Clear Font size');
    expect(doc()).toBe(BODY);
    expect(rowNames(document)).toEqual([]);
    expect(section).not.toBeNull();
    expect(document.activeElement).toBe(section);
  });
});
