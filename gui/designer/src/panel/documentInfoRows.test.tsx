// The name and the version of a template, the document info of its PDF, and the locale
// and the currency of the document, as rows of the key catalog. Driven through the
// document settings over a REAL editor: what each row shows, the bytes an edit leaves,
// and what a value it cannot edit looks like.

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import type { LocaleFacts } from '../engine/types';
import { I18nProvider } from '../i18n/context';
import { ENGINE_ONLY_LOCALES, LOCALES } from '../i18n/locales';
import { addCatalogKey, restoreCatalog } from '../testkit/catalogRelease';
import { DocumentSettingsPage } from './DocumentSettingsPage';
import { CURRENCY_SUGGESTIONS } from './defaultsModel';
import type { DocSection } from './docSections';

afterEach(restoreCatalog);

function Settings({
  text,
  section,
  capabilities,
}: {
  readonly text: string;
  readonly section: DocSection;
  readonly capabilities?: readonly string[];
}) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <DocumentSettingsPage
        controller={editor}
        capabilities={capabilities}
        localeFacts={FACTS}
        maxBytes={2_000_000}
        pages={[]}
        focus={{ section, nonce: 0 }}
        onClose={() => undefined}
      />
      <button type="button" onClick={editor.undo}>
        undo
      </button>
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

const FACTS: LocaleFacts = {
  id: 'ja-JP',
  date: '2026/7/1',
  number: '1,234',
  amount: '¥1,234',
  currencyDefault: 'JPY',
};
const BODY = 'sections:\n  body: { type: flow, items: [] }\n';
const UNSHOWN = "This setting has a value that can't be shown or changed here.";
const SHADE = { enum: ['light', 'dark'] };
const METADATA = 'template.document.metadata';

/** All that a section of the settings says, its title included. */
const said = (title: string) =>
  screen.getByRole('heading', { level: 3, name: title }).parentElement?.textContent;
const doc = () => screen.getByTestId('doc').textContent;
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const press = (name: string) => fireEvent.click(button(name));
const input = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const type = (name: string, value: string) => fireEvent.blur(input(name), { target: { value } });
const select = (name: string) => screen.getByRole<HTMLSelectElement>('combobox', { name });
const pick = (name: string, value: string) => fireEvent.change(select(name), { target: { value } });
const clears = () => screen.queryAllByRole('button', { name: /^Clear/ });
const suggested = (name: string) =>
  Array.from(input(name).list?.options ?? []).map((option) => option.value);

describe('the document info', () => {
  const open = (text: string, capabilities?: readonly string[]) =>
    render(<Settings text={text} section="metadata" capabilities={capabilities} />);

  it.each([
    ['Template name', '', 'name: '],
    ['Template version', '', 'version: '],
    ['Title', 'document:\n', '  title: '],
    ['Description', 'document:\n', '  description: '],
    ['Language', 'document:\n', '  language: '],
  ])('writes the %s typed, and × removes it', (name, map, key) => {
    open(BODY);
    expect(input(name).placeholder).toBe('');
    expect(clears()).toEqual([]);
    type(name, 'fr');
    expect(doc()).toBe(`${BODY}${map}${key}fr\n`);
    press(`Clear ${name}`);
    expect(doc()).toBe(BODY);
    expect(document.activeElement).toBe(input(name));
    press('undo');
    expect(input(name).value).toBe('fr');
    type(name, '');
    expect(doc()).toBe(BODY);
  });

  it('shows a version that is a number, and writes one as a text', () => {
    open(`version: 2\n${BODY}`);
    expect(input('Template version').value).toBe('2');
    fireEvent.blur(input('Template version'));
    expect(doc()).toBe(`version: 2\n${BODY}`);
    type('Template version', '1.10');
    expect(doc()).toBe(`version: "1.10"\n${BODY}`);
    press('Clear Template version');
    expect(doc()).toBe(BODY);
  });

  it('says so of values it cannot show, and × removes them', () => {
    open(
      `name: { a: b }\nversion: [ 1 ]\ndocument: { title: [ a ], description: "a\\nb", keywords: [ k ] }\n${BODY}`,
    );
    expect(screen.getAllByText(UNSHOWN)).toHaveLength(4);
    for (const name of ['Template name', 'Template version', 'Title', 'Description']) {
      press(`Clear ${name}`);
    }
    expect(doc()).toBe(`document: { keywords: [ k ] }\n${BODY}`);
  });

  it.each(['|', '>'])('shows no field for a description written as a YAML block (%s)', (block) => {
    const text = `document:\n  description: ${block}\n    A bill\n${BODY}`;
    open(text);
    expect(screen.getByText(UNSHOWN)).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Description' })).toBeNull();
    press('Clear Description');
    expect(doc()).toBe(BODY);
    type('Description', 'A receipt');
    expect(doc()).toBe(`${BODY}document:\n  description: A receipt\n`);
  });

  it('suggests the languages of the Designer, and takes any other', () => {
    open(BODY);
    expect(suggested('Language')).toEqual(LOCALES.map((locale) => locale.tag));
    expect(suggested('Language')).toContain('en-GB');
    type('Language', 'fr-CA');
    expect(doc()).toContain('language: fr-CA');
  });

  it.each([
    ['Template name', /^Used as the PDF's title .* when Title is empty\./],
    ['Template version', /^For your own records/],
    ['Title', 'The template name is used when this is empty.'],
    ['Language', 'Left empty, the locale of the document is used.'],
  ])('says behind the ? of the %s what it is', (name, words) => {
    open(BODY);
    expect(screen.queryByText(words)).toBeNull();
    press(`About ${name}`);
    expect(screen.getByText(words)).toBeTruthy();
  });

  it.each([
    ['template', ['Template'], 'More template settings', 'name: a\n', 'shade: dark\n'],
    [
      'document info',
      ['DocumentMeta'],
      'More settings',
      'document:\n  title: a\n',
      '  shade: dark\n',
    ],
  ])('has a row for a key the engine added to the %s', (_, shape, more, set, written) => {
    addCatalogKey(shape, 'shade', SHADE);
    open(`${BODY}${set}`);
    press(more);
    pick('shade', 'dark');
    expect(doc()).toBe(`${BODY}${set}${written}`);
    press('Clear shade');
    expect(doc()).toBe(`${BODY}${set}`);
    expect(document.activeElement).toBe(select('shade'));
  });

  it.each([
    ['Template', 'More template settings (1 set)', 'shade: dark\n'],
    ['DocumentMeta', 'More settings (1 set)', 'document: { shade: dark }\n'],
  ])('gives the focus to the name when the last added key of %s goes', (shape, more, set) => {
    addCatalogKey([shape], 'shade', { ...SHADE, 'x-shojiku-capability': 'some.shade' });
    open(`${BODY}${set}`, [METADATA]);
    press(more);
    press('Clear shade');
    expect(doc()).toBe(BODY);
    expect(screen.queryByText(/^More/)).toBeNull();
    expect(document.activeElement).toBe(input('Template name'));
  });

  it('shows only what is set of the document info where the engine does not have it', () => {
    const set = '  title: Invoice\n  language: ja-JP\n';
    open(`name: a\n${BODY}document:\n${set}`, []);
    expect(input('Template name').value).toBe('a');
    expect(screen.getByRole('group', { name: 'Title' }).textContent).toBe('Invoice');
    expect(screen.getByRole('group', { name: 'Language' }).textContent).toBe('ja-JP');
    expect(screen.queryByText('Description')).toBeNull();
    expect(screen.queryByText('Keywords')).toBeNull();
    expect(screen.queryByText(/not onto the page/)).toBeNull();
    press('Clear Title');
    expect(document.activeElement).toBe(input('Template name'));
    press('Clear Language');
    expect(doc()).toBe(`name: a\n${BODY}`);
  });

  it('counts a `~` as unset, and writes over it', () => {
    open(`name: ~\ndocument: ~\n${BODY}`);
    expect(clears()).toEqual([]);
    type('Template name', 'a');
    type('Title', 'b');
    expect(doc()).toBe(`name: a\ndocument:\n  title: b\n${BODY}`);
  });

  it('shows nothing of a document info that is no map', () => {
    open(`document: a\n${BODY}`);
    expect(said('Document properties')).toBe(
      'Document propertiesTemplate name About Template nameTemplate version About Template version',
    );
  });
});

describe('the locale and the currency', () => {
  const open = (text: string, capabilities?: readonly string[]) =>
    render(<Settings text={text} section="locale" capabilities={capabilities} />);
  const ALL = ['template.defaults', 'template.defaults.document'];

  it.each([
    ['Locale', 'locale'],
    ['Currency', 'currency'],
  ])('writes the %s typed, and × removes it', (name, key) => {
    open(BODY);
    expect(clears()).toEqual([]);
    type(name, 'x-any');
    expect(doc()).toBe(`${BODY}defaults:\n  ${key}: x-any\n`);
    press(`Clear ${name}`);
    expect(doc()).toBe(BODY);
    expect(document.activeElement).toBe(input(name));
    press('undo');
    expect(input(name).value).toBe('x-any');
  });

  it('suggests the locales an engine resolves, and the currencies of its packs', () => {
    open(BODY);
    expect(suggested('Locale')).toEqual([
      ...new Set(LOCALES.map((locale) => locale.engineLocale)),
      ...ENGINE_ONLY_LOCALES,
    ]);
    expect(suggested('Locale')).toContain('th-TH');
    expect(suggested('Currency')).toEqual(CURRENCY_SUGGESTIONS);
    expect(suggested('Currency').slice(0, 3)).toEqual(['JPY', 'USD', 'EUR']);
  });

  it('says behind the ? of the locale that the preview does not follow it', () => {
    open(BODY);
    expect(screen.queryByText(/preview doesn't follow/)).toBeNull();
    press('About Locale');
    expect(screen.getByText(/preview doesn't follow/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'About Currency' })).toBeNull();
  });

  it('says so of values it cannot show, and × removes them', () => {
    open(
      `defaults: { locale: [ ja-JP ], currency: { code: JPY }, style: { fontSize: 9 } }\n${BODY}`,
    );
    expect(screen.getAllByText(UNSHOWN)).toHaveLength(2);
    press('Clear Locale');
    press('Clear Currency');
    expect(doc()).toBe(`defaults: { style: { fontSize: 9 } }\n${BODY}`);
  });

  it('shows no field for a currency written as a YAML block', () => {
    open(`defaults:\n  currency: |\n    JPY\n${BODY}`);
    expect(screen.getByText(UNSHOWN)).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Currency' })).toBeNull();
    press('Clear Currency');
    expect(doc()).toBe(BODY);
    type('Currency', 'JPY');
    expect(doc()).toBe(`${BODY}defaults:\n  currency: JPY\n`);
  });

  it('has a row for a key the engine added to the defaults', () => {
    addCatalogKey(['TemplateDefaults'], 'shade', SHADE);
    const text = `defaults: { style: { fontSize: 9 }, formats: { date: long } }\n${BODY}`;
    open(text, ALL);
    press('More settings');
    pick('shade', 'dark');
    expect(doc()).toContain('formats: { date: long }, shade: dark }');
    press('Clear shade');
    expect(doc()).toBe(text);
    expect(screen.queryByText('style')).toBeNull();
    expect(screen.queryByText('formats')).toBeNull();
  });

  it('gives the focus to the locale when the last added key goes', () => {
    addCatalogKey(['TemplateDefaults'], 'shade', {
      ...SHADE,
      'x-shojiku-capability': 'some.shade',
    });
    open(`${BODY}defaults: { shade: dark }\n`, ALL);
    press('More settings (1 set)');
    press('Clear shade');
    expect(doc()).toBe(BODY);
    expect(document.activeElement).toBe(input('Locale'));
  });

  it.each([
    ['none of it', []],
    ['the defaults alone', ['template.defaults']],
    ['no defaults', ['template.defaults.document']],
  ])('shows only what is set, with no word of what it does, on an engine with %s', (_, has) => {
    const { unmount } = open(BODY, has);
    expect(said('Locale & currency')).toBe('Locale & currency');
    unmount();
    open(`${BODY}defaults: { locale: ja-JP, currency: JPY }\n`, has);
    expect(screen.getByRole('group', { name: 'Locale' }).textContent).toBe('ja-JP');
    expect(screen.queryByText(/^Dates print as/)).toBeNull();
    expect(screen.queryByText(/^Amounts print like/)).toBeNull();
    press('Clear Locale');
    press('Clear Currency');
    expect(doc()).toBe(BODY);
  });

  it('says what the engine prints with them, where it takes them', () => {
    open(BODY, ALL);
    expect(screen.getByText(/^Dates print as/)).toBeTruthy();
    expect(screen.getByText(/^Amounts print like/)).toBeTruthy();
  });

  it('shows nothing of defaults that are no map', () => {
    open(`defaults: a\n${BODY}`, ALL);
    expect(said('Locale & currency')).toBe('Locale & currency');
  });
});
