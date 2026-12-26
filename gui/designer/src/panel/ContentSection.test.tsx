// The content tab over a REAL editing session: what the text/data switch and
// the insert menus leave in the document.
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { type EditorController, useEditor } from '../editor/useEditor';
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

let session: EditorController;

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
  return { select: (next: string) => view.rerender(<Host source={source} path={next} />) };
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

describe('the insert menus', () => {
  it('never prints the field another declaration of that name reads', () => {
    open(page(item('text: a\nbindings: { total: { key: other } }')));
    retype(/^Total/);
    expect(read()).toEqual({
      text: '{total1}',
      bindings: { total: { key: 'other' }, total1: { key: 'total' } },
    });
  });

  it('does so in a link too', () => {
    open(page(item("text: a\nlink: { url: 'https://x.test/' }\nbindings: { total: { key: b } }")));
    const url = screen.getByLabelText('Link') as HTMLInputElement;
    url.setSelectionRange(url.value.length, url.value.length);
    fireEvent.click(screen.getByRole('button', { name: 'Insert a data field into the link' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /^Total/ }));
    fireEvent.blur(url);
    expect(read()).toEqual({
      text: 'a',
      link: { url: 'https://x.test/{total1}' },
      bindings: { total: { key: 'b' }, total1: { key: 'total' } },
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
