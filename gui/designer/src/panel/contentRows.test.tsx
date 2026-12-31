// The rows of the content tab, driven through PropertyPanel over a REAL editor: a
// QR code's error correction, an image's fit and a page number's pattern. Where
// each sits, which items get it, how each authored shape reads, what an edit
// writes and undoes, and the edits that must write nothing.

import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { en } from '../i18n/catalog/en';
import { I18nProvider } from '../i18n/context';
import { itemKey, releaseCatalog, restoreCatalog } from '../testkit/catalogRelease';
import { PropertyPanel } from './PropertyPanel';

afterEach(restoreCatalog);

const item = (i: number) => `sections.body.items[${i}]`;
const [ABSENT, HIGH, MEDIUM, REFUSED, LIST, MAP, EMPTY, BOOL, TEXT, GRID] = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
].map(item);

const SOURCE = `sections:
  body:
    type: flow
    items:
      - { type: qr_code, box: { w: 60, h: 60 }, text: https://example.com }
      - { type: qr_code, box: { w: 60, h: 60 }, text: https://example.com, errorCorrection: high }
      - { type: qr_code, box: { w: 60, h: 60 }, text: https://example.com, errorCorrection: medium }
      - { type: qr_code, box: { w: 60, h: 60 }, text: https://example.com, errorCorrection: LOW }
      - { type: qr_code, box: { w: 60, h: 60 }, text: https://example.com, errorCorrection: [high] }
      - { type: qr_code, box: { w: 60, h: 60 }, text: https://example.com, errorCorrection: { a: 1 } }
      - { type: qr_code, box: { w: 60, h: 60 }, text: https://example.com, errorCorrection: "" }
      - { type: qr_code, box: { w: 60, h: 60 }, text: https://example.com, errorCorrection: true }
      - { type: text, text: hello }
      - type: char_grid
        data: { key: manuscript }
        grid: { charsPerLine: 20, lines: 10 }
`;

/** A QR code ITEM inside a column's free-layout cell — an ordinary item there. */
const CELL_SOURCE = `sections:
  body:
    type: flow
    items:
      - type: table
        data: { key: rows }
        columns:
          - label: Code
            cell:
              items:
                - { type: qr_code, box: { x: 0, y: 0, w: 40, h: 40 }, data: { key: u } }
`;
const CELL_QR = 'sections.body.items[0].columns[0].cell.items[0]';

function Harness({ path, source = SOURCE }: { readonly path: string; readonly source?: string }) {
  const editor = useEditor(source);
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path={path} />
      <pre data-testid="doc">{editor.text}</pre>
      <output data-testid="revision">{editor.revision}</output>
      <button type="button" onClick={editor.undo}>
        undo
      </button>
    </I18nProvider>
  );
}

const LABEL = 'Error correction';
const select = () => screen.getByLabelText(LABEL) as HTMLSelectElement;
const doc = () => screen.getByTestId('doc').textContent ?? '';
const revision = () => screen.getByTestId('revision').textContent;
/** The line of the item at `index` in the flow-style fixture, as serialized. */
const line = (index: number) => doc().split('\n')[4 + index];
const pick = (value: string) => fireEvent.change(select(), { target: { value } });

describe('the error correction of a QR code', () => {
  it('sits in the content section, under the content fields', () => {
    render(<Harness path={ABSENT} />);
    const section = select().closest('section');
    expect(section).not.toBeNull();
    const controls = within(section as HTMLElement).getAllByRole('combobox');
    // The content-source select comes first; the level is the section's last.
    expect(controls.at(-1)).toBe(select());
    expect(controls.indexOf(select())).toBeGreaterThan(0);
  });

  it('offers the unset row, which names the level drawn, and the four levels, in the engine’s order', () => {
    render(<Harness path={ABSENT} />);
    expect([...select().options].map((o) => [o.value, o.textContent])).toEqual([
      ['', 'M: medium (about 15%) (not set)'],
      ['low', 'L: low (about 7%)'],
      ['medium', 'M: medium (about 15%)'],
      ['quartile', 'Q: quartile (about 25%)'],
      ['high', 'H: high (about 30%)'],
    ]);
    expect(select().value).toBe('');
  });

  it('is offered on a QR code and on no other content-tab item', () => {
    for (const path of [TEXT, GRID]) {
      const { unmount } = render(<Harness path={path} />);
      expect(screen.queryByLabelText(LABEL)).toBeNull();
      unmount();
    }
  });

  it('is below its label at full width, where its words are not cut', () => {
    render(<Harness path={ABSENT} />);
    expect(select().closest('.col-span-full')).not.toBeNull();
  });

  it('reads an explicit medium apart from an unset level', () => {
    const { unmount } = render(<Harness path={MEDIUM} />);
    expect(select().value).toBe('medium');
    unmount();
    render(<Harness path={ABSENT} />);
    expect(select().value).toBe('');
  });

  it('shows a spelling the engine refuses as itself', () => {
    render(<Harness path={REFUSED} />);
    expect(select().value).toBe('LOW');
    expect(select().selectedOptions[0].textContent).toBe('LOW');
  });

  it('writes the picked level at the item’s top level, and one undo removes it', () => {
    render(<Harness path={ABSENT} />);
    const before = doc();
    const rev = Number(revision());
    pick('high');
    expect(line(0)).toBe(
      '      - { type: qr_code, box: { w: 60, h: 60 }, text: https://example.com, errorCorrection: high }',
    );
    expect(doc()).not.toContain('style');
    expect(Number(revision())).toBe(rev + 1);
    fireEvent.click(screen.getByRole('button', { name: 'undo' }));
    expect(doc()).toBe(before);
  });

  it('removes the key when the unset row is picked, or by the row’s ×', () => {
    const bare = '      - { type: qr_code, box: { w: 60, h: 60 }, text: https://example.com }';
    const { unmount } = render(<Harness path={HIGH} />);
    pick('');
    expect(line(1)).toBe(bare);
    unmount();
    render(<Harness path={HIGH} />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear Error correction' }));
    expect(line(1)).toBe(bare);
    expect(document.activeElement).toBe(select());
  });

  it('writes nothing when the shown level is picked again', () => {
    render(<Harness path={HIGH} />);
    const before = doc();
    const rev = revision();
    pick('high');
    expect(revision()).toBe(rev);
    expect(doc()).toBe(before);
  });

  it.each([
    ['a list', LIST, 4],
    ['a map', MAP, 5],
    ['an empty string', EMPTY, 6],
    ['a boolean', BOOL, 7],
  ])(
    'says that an unreadable level (%s) cannot be changed here, and clears it',
    (_, path, index) => {
      render(<Harness path={path} />);
      expect(screen.queryByLabelText(LABEL, { selector: 'select' })).toBeNull();
      const row = screen.getByRole('group', { name: LABEL });
      expect(within(row).getByText(/can't be shown or changed here/)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Clear Error correction' }));
      expect(line(index)).toBe(
        '      - { type: qr_code, box: { w: 60, h: 60 }, text: https://example.com }',
      );
      expect(document.activeElement).toBe(select());
    },
  );

  it('offers the field on a QR code inside a column’s free-layout cell', () => {
    render(<Harness path={CELL_QR} source={CELL_SOURCE} />);
    pick('high');
    expect(doc()).toContain(
      '- { type: qr_code, box: { x: 0, y: 0, w: 40, h: 40 }, data: { key: u }, errorCorrection: high }',
    );
  });

  it('explains the level behind its ?', () => {
    render(<Harness path={ABSENT} />);
    fireEvent.click(screen.getByRole('button', { name: 'How much damage it survives' }));
    expect(screen.getByText(en.chrome['help.errorCorrection.body'])).toBeTruthy();
  });
});

/** One item, on its content tab. */
const one = (item: string) => `sections:\n  body:\n    items:\n      - { ${item} }\n`;

describe('the fit of an image', () => {
  const FIT = 'Fit mode';
  const button = () => screen.getByRole('button', { name: FIT });

  it('is below its label, in words with a picture, and has a × once it is set', () => {
    render(<Harness path={ABSENT} source={one('type: image, src: a.png')} />);
    const row = screen.getByRole('group', { name: FIT });
    expect(row.className).toContain('col-span-full');
    expect(button().textContent).toBe('(Default: fit inside)');
    expect(screen.queryByRole('button', { name: 'Clear Fit mode' })).toBeNull();
    fireEvent.click(button());
    fireEvent.click(screen.getByRole('option', { name: 'Fill the box (overflow is cut)' }));
    expect(doc()).toBe(one('type: image, src: a.png, fit: cover'));
    expect(button().querySelector('svg')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Clear Fit mode' }));
    expect(doc()).toBe(one('type: image, src: a.png'));
    expect(document.activeElement).toBe(button());
  });

  it('writes the default when it is picked, and removes the key on the default row', () => {
    render(<Harness path={ABSENT} source={one('type: image, src: a.png')} />);
    fireEvent.click(button());
    fireEvent.click(
      screen.getByRole('option', { name: 'Fit inside (nothing cut, space may remain)' }),
    );
    expect(doc()).toBe(one('type: image, src: a.png, fit: contain'));
    fireEvent.click(button());
    fireEvent.click(screen.getByRole('option', { name: '(Default: fit inside)' }));
    expect(doc()).toBe(one('type: image, src: a.png'));
  });

  it('is a row without a control over a value it cannot show', () => {
    render(<Harness path={ABSENT} source={one('type: image, src: a.png, fit: 5')} />);
    expect(screen.queryByRole('button', { name: FIT })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Clear Fit mode' }));
    expect(doc()).toBe(one('type: image, src: a.png'));
  });
});

describe('the pattern of a page number', () => {
  const field = () => screen.getByLabelText('Pattern') as HTMLInputElement;

  it('shows the engine’s own while unset, and takes one of any length', () => {
    render(<Harness path={ABSENT} source={one('type: page_number')} />);
    expect(screen.getByRole('heading', { name: 'Content' })).toBeTruthy();
    expect(field().placeholder).toBe('{page} / {pages}');
    expect(field().maxLength).toBe(-1);
    const long = `{page}${'x'.repeat(100)}`;
    fireEvent.blur(field(), { target: { value: long } });
    expect(doc()).toContain(long);
    fireEvent.click(screen.getByRole('button', { name: 'Clear Pattern' }));
    expect(doc()).toBe(one('type: page_number'));
  });

  it('follows the engine to another pattern of its own', () => {
    releaseCatalog(itemKey('page_number', 'format'), 'x-shojiku-initial', 'p. {page}');
    render(<Harness path={ABSENT} source={one('type: page_number')} />);
    expect(field().placeholder).toBe('p. {page}');
  });

  it.each([
    ['a line feed', '"a\\nb"'],
    ['a carriage return', '"a\\rb"'],
  ])('keeps a pattern with %s, which one line cannot show', (_, pattern) => {
    const source = one(`type: page_number, format: ${pattern}`);
    render(<Harness path={ABSENT} source={source} />);
    expect(screen.queryByRole('textbox', { name: 'Pattern' })).toBeNull();
    expect(screen.getByText(/can't be shown or changed here/)).toBeTruthy();
    expect(doc()).toBe(source);
    fireEvent.click(screen.getByRole('button', { name: 'Clear Pattern' }));
    expect(doc()).toBe(one('type: page_number'));
  });

  it('explains its tokens behind its ?', () => {
    render(<Harness path={ABSENT} source={one('type: page_number')} />);
    expect(screen.queryByText(/\{page\} for this page/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'About Pattern' }));
    expect(screen.getByText(/\{page\} for this page/)).toBeTruthy();
  });
});
