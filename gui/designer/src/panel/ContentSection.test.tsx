// The content tab over a REAL editing session: what the text/data switch and
// the insert menus leave in the document.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { PropertyPanel } from './PropertyPanel';

const FIRST = 'sections.body.items[0]';
const ROW = `${FIRST}.item.items[0]`;

const DEFINITIONS = `
type: object
properties:
  total: { type: string, title: Total }
  total2: { type: string, title: Second }
  品名: { type: string, title: Product }
  rows:
    type: array
    items:
      type: object
      properties:
        total: { type: string, title: Row total }
        total1: { type: string, title: Row total 1 }
`;

const item = (body: string) => `- type: text\n${body.replace(/^/gm, '  ')}`;
const page = (...items: string[]) =>
  `sections:\n  body:\n    type: flow\n    items:\n${items.join('\n').replace(/^/gm, '      ')}\n`;
const inRow = (body: string) =>
  page(
    `- type: repeat_flow\n  data: { key: rows }\n  item:\n    items:\n${item(body).replace(/^/gm, '      ')}`,
  );

let session: ReturnType<typeof useEditor>;

function Host({ source, path }: { readonly source: string; readonly path: string }) {
  session = useEditor(source);
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={session} path={path} definitions={DEFINITIONS} />
    </I18nProvider>
  );
}

function open(source: string, path = FIRST) {
  const view = render(<Host source={source} path={path} />);
  return {
    unmount: view.unmount,
    select: (next: string) => view.rerender(<Host source={source} path={next} />),
  };
}

function read(path = FIRST) {
  const { type: _, ...rest } = session.read(path) as Record<string, unknown>;
  return rest;
}

function switchTo(target: 'text' | 'data') {
  fireEvent.change(screen.getByLabelText('Content source'), { target: { value: target } });
}

/** Delete everything in the text field, then pick `field` from its menu. */
function retype(field: RegExp) {
  const text = screen.getByLabelText('Text');
  text.textContent = '';
  fireEvent.click(screen.getByRole('button', { name: 'Insert a data field' }));
  fireEvent.click(screen.getByRole('menuitem', { name: field }));
  fireEvent.blur(text);
}

describe('the switch between data and text', () => {
  it('uses the declaration the item already has', () => {
    open(
      page(
        item(
          "data: { key: 品名 }\nlink: { url: 'https://x.test/{f1}' }\nbindings: { f1: { key: 品名 } }",
        ),
      ),
    );
    switchTo('text');
    expect(read()).toEqual({
      text: '{f1}',
      link: { url: 'https://x.test/{f1}' },
      bindings: { f1: { key: '品名' } },
    });
  });

  it('forgets a mixed text once the item has been switched from another one', () => {
    open(
      page(
        item("text: '{f1} san'\nbindings: { f1: { key: 品名, placeholder: '-', format: symbol } }"),
      ),
    );
    const setData = (key: string, value: string) =>
      act(() => {
        session.apply({ op: 'setScalar', path: FIRST, keys: ['data', key], value });
      });
    switchTo('data');
    setData('key', '品名');
    setData('placeholder', '-');
    setData('format', 'name');
    switchTo('text');
    expect(read().text).toBe('{f1:name}');
    switchTo('data');
    expect(read()).not.toHaveProperty('bindings.f1');
    setData('key', '');
    switchTo('text');
    expect(read().text).toBe('');
  });

  it('names a declaration past the fields of the row and of the document', () => {
    // `total` is a field of both, `total1` of the row only, `total2` of the
    // document only.
    open(inRow('data: { key: total, scope: document }'), ROW);
    switchTo('text');
    expect(read(ROW)).toEqual({
      text: '{total3}',
      bindings: { total3: { key: 'total', scope: 'document' } },
    });
  });
});

describe('a switch the document refuses', () => {
  const REFUSED =
    "This item can't be switched: its `bindings:` or `data:` is not written as a map.";
  const OTHER = 'sections.body.items[1]';
  const BROKEN = page(item('text: a'), item('data: { key: 住所 }\nbindings: 3'));

  function refuse() {
    const host = open(BROKEN, OTHER);
    expect(screen.queryByText(REFUSED)).toBeNull();
    const before = session.text;
    switchTo('text');
    expect(screen.getByText(REFUSED).tagName).toBe('OUTPUT');
    expect(session.text).toBe(before);
    expect((screen.getByLabelText('Content source') as HTMLSelectElement).value).toBe('data');
    return host;
  }

  it('says why, for a map that is not written as one', () => {
    refuse();
  });

  // The strip above the page says why (`hooks/useEditNotice`).
  it.each([
    [
      'the declarations it needs to add to',
      page(
        item("text: '{f1}'\nbindings: &b { f1: { key: 品名 } }"),
        item('data: { key: 住所 }\nbindings: *b'),
      ),
      OTHER,
    ],
    ['the data it drops', page(item('data: &d { key: 住所 }'), item('data: *d')), FIRST],
  ])('leaves the reason to the strip when an alias shares %s', (_what, source, path) => {
    open(source, path);
    const refused = vi.fn();
    session.subscribeRefused(refused);
    const before = session.text;
    switchTo('text');
    expect(refused.mock.calls.map(([error]) => error.code)).toEqual(['aliased']);
    expect(session.text).toBe(before);
    expect(screen.queryByText(REFUSED)).toBeNull();
  });

  it('takes the reason away when the document changes', () => {
    refuse();
    act(() => {
      session.apply({ op: 'setScalar', path: FIRST, keys: ['text'], value: 'a' });
    });
    expect(screen.queryByText(REFUSED)).toBeNull();
    switchTo('text');
    expect(screen.getByText(REFUSED)).toBeTruthy();
    act(() => session.undo());
    expect(screen.queryByText(REFUSED)).toBeNull();
  });

  it('takes it away for good when another item is selected', () => {
    const { select } = refuse();
    select(FIRST);
    expect(screen.queryByText(REFUSED)).toBeNull();
    select(OTHER);
    expect(screen.queryByText(REFUSED)).toBeNull();
  });
});

describe('the insert menus', () => {
  it('never prints the field another declaration of that name reads', () => {
    open(page(item('text: a\nbindings: { total: { key: other } }')));
    retype(/^Total/);
    expect(read()).toEqual({
      text: '{total1}',
      bindings: { total: { key: 'other' }, total1: { key: 'total' } },
    });
  });

  it.each([
    [/^Total/, 'total', "{ key: '' }", '{total1}', { total1: { key: 'total' } }],
    [/^Product/, 'f1', "{ key: '', placeholder: keep }", '{f2}', { f2: { key: '品名' } }],
  ])('leaves %s the name of an entry that names no field', (field, name, entry, text, added) => {
    open(page(item(`text: a\nbindings: { ${name}: ${entry} }`)));
    const before = (read().bindings as Record<string, unknown>)[name];
    retype(field);
    expect(read()).toEqual({ text, bindings: { [name]: before, ...added } });
  });

  /** Add `field` at the end of the link. */
  function pickForLink(field: RegExp) {
    const url = screen.getByLabelText('Link') as HTMLInputElement;
    url.setSelectionRange(url.value.length, url.value.length);
    fireEvent.click(screen.getByRole('button', { name: 'Insert a data field into the link' }));
    fireEvent.click(screen.getByRole('menuitem', { name: field }));
    fireEvent.blur(url);
  }

  it('does so in a link too', () => {
    open(page(item("text: a\nlink: { url: 'https://x.test/' }\nbindings: { total: { key: b } }")));
    pickForLink(/^Total/);
    expect(read()).toEqual({
      text: 'a',
      link: { url: 'https://x.test/{total1}' },
      bindings: { total: { key: 'b' }, total1: { key: 'total' } },
    });
  });

  it('leaves an entry that names no field alone in a link too', () => {
    open(page(item("text: a\nlink: { url: 'https://x.test/' }\nbindings: { total: { key: '' } }")));
    pickForLink(/^Total/);
    expect(read()).toEqual({
      text: 'a',
      link: { url: 'https://x.test/{total1}' },
      bindings: { total: { key: '' }, total1: { key: 'total' } },
    });
  });

  it('reads a field of the document from the link of a row', () => {
    open(inRow("text: a\nlink: { url: 'https://x.test/' }"), ROW);
    pickForLink(/^Second/);
    expect(read(ROW)).toEqual({
      text: 'a',
      link: { url: 'https://x.test/{total21}' },
      bindings: { total21: { key: 'total2', scope: 'document' } },
    });
  });

  it.each([
    [/^Total/, "{ key: total, placeholder: '-' }"],
    [/^Total/, "{ key: total, scope: document, placeholder: '-' }"],
    [/^Product/, "{ key: 品名, placeholder: '-' }"],
    [/^Product/, "{ key: 品名, scope: document, placeholder: '-' }"],
  ])('keeps the declaration when %s is deleted and picked again, from %s', (field, data) => {
    open(page(item(`data: ${data}`)));
    switchTo('text');
    const before = read();
    expect(before).toHaveProperty('bindings');
    retype(field);
    expect(read()).toEqual(before);
  });
});
