// The style of the circle around a text, on its content tab: the rows of the keys
// the circle takes, written under `mark:` and nowhere else.

import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useEditor } from '../editor/useEditor';
import type { DefaultsSection } from '../hooks/useDocViews';
import { I18nProvider } from '../i18n/context';
import { addCatalogKey, releaseCatalog, restoreCatalog } from '../testkit/catalogRelease';
import { flowDocument, ITEM } from '../testkit/entryTable/entry';
import { PropertyPanel } from './PropertyPanel';
import { TEXT_MARK_CAPABILITY } from './textMarkModel';

afterEach(restoreCatalog);

interface PanelProps {
  readonly text: string;
  readonly capabilities?: readonly string[];
  readonly onNavigateDefaults?: (section: DefaultsSection) => void;
}

function Harness({ text, ...props }: PanelProps) {
  const editor = useEditor(text);
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path={ITEM} {...props} />
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

const source = (mark: string, style = '') =>
  `styles:
  bold: { borderWidth: 3 }
  sides: { borderWidth: { top: 3 }, borderColor: { top: "#ff0000" } }
${flowDocument(`{ type: text, text: a, mark: ${mark}${style} }`)}`;

function open(text: string, capabilities?: readonly string[]) {
  const onNavigateDefaults = vi.fn();
  render(
    <Harness text={text} capabilities={capabilities} onNavigateDefaults={onNavigateDefaults} />,
  );
  return onNavigateDefaults;
}

/** The rows of the circle's section: the tab has others. */
const rows = () =>
  Array.from(
    (
      screen.getByRole('combobox', { name: 'Draw a circle' }).closest('section') as HTMLElement
    ).querySelectorAll('[data-field-row] [id$="-label"]'),
    (label) => label.textContent,
  );
const doc = () => screen.getByTestId('doc').textContent;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const field = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement;

function type(name: string, text: string) {
  fireEvent.change(field(name), { target: { value: text } });
  fireEvent.blur(field(name));
}

it('has a row for each key the circle takes', () => {
  open(source('{}'));
  expect(rows()).toEqual(['Background', 'Border width', 'Border color', 'Opacity']);
});

it('writes a key under the circle, and keeps the circle when the key goes', () => {
  open(source('{}'));
  expect(field('Border width').placeholder).toBe('1');
  press('Increase Border width');
  expect(doc()).toBe(source('{ style: { borderWidth: 1.5 } }'));
  press('Clear Border width');
  expect(doc()).toBe(source('{}'));
  type('Opacity', '40');
  expect(doc()).toBe(source('{ style: { opacity: 0.4 } }'));
});

it('reads the circle’s own style and named styles, not the text’s', () => {
  const onNavigateDefaults = open(source('{ styleNames: [bold] }', ', style: { opacity: 0.5 }'));
  expect(field('Opacity').placeholder).toBe('100');
  expect(field('Border width').placeholder).toBe('3');
  fireEvent.click(screen.getByRole('button', { name: /^From style "bold"/ }));
  expect(onNavigateDefaults).toHaveBeenCalledWith('styles');
});

it('says that a named style gives each side a border, and does not step from it', () => {
  open(source('{ styleNames: [sides] }'));
  const said = 'From style "sides" (each side has its own border)';
  expect(field('Border width').placeholder).toBe('');
  expect(screen.getAllByText(said)).toHaveLength(2);
  const color = screen.getByRole('group', { name: 'Border color', description: said });
  expect(within(color).queryByText('Not set')).toBeNull();
  for (const step of ['Increase', 'Decrease']) {
    const button = screen.getByRole('button', { name: `${step} Border width` });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  }
  type('Border width', '2');
  expect(doc()).toBe(source('{ styleNames: [ sides ], style: { borderWidth: 2 } }'));
});

it('has a row for a key the engine added to the circle', () => {
  addCatalogKey(['Style'], 'glow', { enum: ['none', 'soft'], 'x-shojiku-initial': 'none' });
  releaseCatalog(['TextMark'], 'x-shojiku-style-keys', ['borderWidth', 'glow']);
  open(source('{}'));
  expect(rows()).toEqual(['Border width', 'glow']);
  fireEvent.change(screen.getByLabelText('glow'), { target: { value: 'soft' } });
  expect(doc()).toBe(source('{ style: { glow: soft } }'));
});

it('shows a key the circle does not take with its value, and × removes it', () => {
  open(source('{ style: { fontSize: 12 } }'));
  const row = screen.getByRole('group', {
    name: 'Font size',
    description: 'This setting has no effect here.',
  });
  expect(within(row).getByText('12pt')).toBeTruthy();
  press('Clear Font size');
  expect(doc()).toBe(source('{}'));
});

it('puts the focus on the switch of the circle when × takes the last row away', () => {
  open(source('{ style: { fontSize: 12 } }'), [TEXT_MARK_CAPABILITY]);
  expect(rows()).toEqual(['Font size']);
  press('Clear Font size');
  expect(rows()).toEqual([]);
  expect(document.activeElement).toBe(screen.getByLabelText('Draw a circle'));
});

it('has no row for a key of an engine that takes no style on the circle, but for a set one', () => {
  const older = [TEXT_MARK_CAPABILITY, 'style.border'];
  open(source('{ style: { borderColor: "#ff0000" } }'), older);
  expect(rows()).toEqual(['Border color']);
  press('Clear Border color');
  expect(rows()).toEqual([]);
  expect(doc()).toBe(source('{}'));
});
