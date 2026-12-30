// The places a table column's fields look for a value, and their order, are the
// engine's: each case states another order in the key catalog, as an engine
// release would, and the panel follows it.

import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { PropertyPanel } from './PropertyPanel';

/** The layers of a text column's `fontSize`, in this test's engine. */
const order = vi.hoisted(() => ({ layers: [] as string[] }));

vi.mock('../../../../engine/authoring/reference/catalog.schema.json', async (original) => {
  const catalog = structuredClone((await original<{ default: CatalogDocument }>()).default);
  catalog.$defs.Column.properties.style['x-shojiku-style-below'].fontSize = [
    { part: 'body', layers: order.layers },
  ];
  return { default: catalog };
});

interface CatalogDocument {
  readonly $defs: {
    readonly Column: {
      readonly properties: {
        readonly style: { readonly 'x-shojiku-style-below': Record<string, unknown> };
      };
    };
  };
}

function Panel() {
  const editor = useEditor(`
sections:
  body:
    type: flow
    items:
      - type: table
        data: { key: rows }
        style: { fontSize: 12 }
        header: { style: { fontSize: 20 } }
        row: { style: { fontSize: 13 } }
        columns: [{ label: A, data: { key: a } }]
`);
  return (
    <I18nProvider locale="en">
      <PropertyPanel controller={editor} path="sections.body.items[0].columns[0]" />
    </I18nProvider>
  );
}

const sizeAfter = (...layers: string[]) => {
  order.layers.splice(0, order.layers.length, ...layers);
  render(<Panel />);
  return screen.getByLabelText<HTMLInputElement>('Font size').value;
};

afterEach(() => {
  order.layers.length = 0;
});

it('shows the header row’s value where the engine looks there', () => {
  expect(sizeAfter('header')).toBe('20');
});

it('shows the table’s where the engine passes the rows by', () => {
  expect(sizeAfter('table', 'row')).toBe('12');
});

it('shows no value where a place it does not know may have one', () => {
  expect(sizeAfter('zone', 'table')).toBe('');
  expect(screen.queryByText('Inherited from the level above')).toBeNull();
});
