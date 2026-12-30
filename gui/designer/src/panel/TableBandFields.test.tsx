import type { Op, ReadFn } from '@shojiku/designer-core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n/context';
import { cascadeContext } from '../toolbar/cascade';
import { headerFillOf, readBandCascades } from './bandCascade';
import {
  bodyValignHost,
  headerValignHost,
  TableBandFields,
  type ValignHost,
} from './TableBandFields';
import { TABLE_HEADER_FILL } from './tableStyleModel';

const TABLE = 'sections.body.items[0]';
const FLOOR = { textAlign: 'left', color: '#000000', fontWeight: 'normal' };

/** A `read` over one document literal, resolving ANY structural path the way the
 * real `Editor.read` does. */
function reader(doc: Record<string, unknown>): ReadFn {
  return (path: string) => {
    let cursor: unknown = doc;
    for (const step of path.split(/[.[\]]/).filter((s) => s !== '')) {
      if (typeof cursor !== 'object' || cursor === null) {
        return undefined;
      }
      cursor = (cursor as Record<string, unknown>)[step];
    }
    return cursor;
  };
}

function docWith(table: unknown, rest: Record<string, unknown> = {}): Record<string, unknown> {
  return { sections: { body: { items: [table] } }, ...rest };
}

/** Mount the four controls over one band of one document, and return the ops
 * they dispatch. `owner` picks which of the three hosts is being reproduced. */
function band(
  doc: Record<string, unknown>,
  owner: 'header' | 'row' | 'column',
  options: {
    readonly headerFill?: boolean;
    readonly host?: Partial<{ fontFamilies: string[]; verticalAlign: ValignHost; fill: boolean }>;
  } = {},
) {
  const read = reader(doc);
  const onOp = vi.fn<(op: Op | null) => void>();
  const ctx =
    owner === 'column'
      ? cascadeContext(read, `${TABLE}.columns[0]`, FLOOR)
      : readBandCascades(read, TABLE, FLOOR)[owner];
  const path = owner === 'column' ? `${TABLE}.columns[0]` : TABLE;
  const keys = owner === 'column' ? ['style'] : [owner, 'style'];
  render(
    <I18nProvider locale="en">
      <TableBandFields
        ctx={ctx}
        path={path}
        keys={keys}
        host={{ fontFamilies: [], verticalAlign: false, fill: true, ...options.host }}
        headerFill={options.headerFill === true ? headerFillOf(ctx, TABLE_HEADER_FILL) : undefined}
        onOp={onOp}
      />
    </I18nProvider>,
  );
  return onOp;
}

function boldBox() {
  return screen.getByRole<HTMLInputElement>('checkbox', { name: 'Bold' });
}

/** The alignment options are a fieldset-based `Segmented`: the GROUP answers to
 * role `group`, its options to role `radio`. */
function alignment(name: string) {
  return screen.getByRole<HTMLInputElement>('radio', { name });
}

/** The source LINES on screen, as text. */
function originLines(): string[] {
  return [...document.querySelectorAll('p')].map((line) => line.textContent ?? '');
}

/** What a control is described by, or `null`. */
function described(control: Element): string | null {
  const id = control.getAttribute('aria-describedby');
  return id === null ? null : (document.getElementById(id)?.textContent ?? '');
}

/** The colour a swatch trigger PAINTS. The trigger carries no text — the value
 * reaches the DOM only as the chip's inline fill, which `isHexColor` gates, so
 * this is also the assertion that a hostile string never becomes CSS. */
function chipFill(name: string): string {
  const chip = screen.getByRole('button', { name }).querySelector('.sj-color-chip');
  return chip?.getAttribute('style') ?? '';
}

describe('TableBandFields — the control shows what the PAGE does', () => {
  // The item's headline defect: the body band is bold via the document defaults
  // and the box read unchecked, so the panel contradicted the document.
  it('checks Bold when the cascade supplies it and nothing is authored here', () => {
    band(docWith({ type: 'table' }, { defaults: { style: { fontWeight: 'bold' } } }), 'row');
    expect(boldBox().checked).toBe(true);
  });

  it('checks Bold on a COLUMN whose row band is bold', () => {
    band(
      docWith({
        type: 'table',
        row: { style: { fontWeight: 'bold' } },
        columns: [{ label: 'a' }],
      }),
      'column',
    );
    expect(boldBox().checked).toBe(true);
  });

  it('selects the alignment a right-aligned row band gives a column', () => {
    band(
      docWith({
        type: 'table',
        row: { style: { textAlign: 'right' } },
        columns: [{ label: 'a' }],
      }),
      'column',
    );
    expect(alignment('Right').checked).toBe(true);
    expect(alignment('Left').checked).toBe(false);
  });

  it('seeds the colour swatch from the cascade', () => {
    band(docWith({ type: 'table', style: { color: '#00aa00' } }), 'row');
    expect(chipFill('Color')).toContain('rgb(0, 170, 0)');
  });
});

describe('TableBandFields — the ops are cascade-aware', () => {
  it('authors an explicit override when unchecking an inherited Bold', () => {
    const onOp = band(
      docWith({ type: 'table' }, { defaults: { style: { fontWeight: 'bold' } } }),
      'row',
    );
    fireEvent.click(boldBox());
    expect(onOp).toHaveBeenCalledTimes(1);
    expect(onOp).toHaveBeenCalledWith({
      op: 'setScalar',
      path: TABLE,
      keys: ['row', 'style', 'fontWeight'],
      value: 'normal',
    });
  });

  it('drops the own key rather than restating the default', () => {
    const onOp = band(docWith({ type: 'table', row: { style: { fontWeight: 'bold' } } }), 'row');
    fireEvent.click(boldBox());
    expect(onOp).toHaveBeenCalledWith({
      op: 'removeKey',
      path: TABLE,
      keys: ['row', 'style', 'fontWeight'],
    });
  });

  // A native radio fires no change for the checked option, so the "re-pick the
  // active alignment" path never reaches the model — which is the same outcome
  // the model would produce. The requirement is that NOTHING is authored.
  it('authors nothing when the shown alignment is the cascade’s own', () => {
    const onOp = band(
      docWith({
        type: 'table',
        row: { style: { textAlign: 'right' } },
        columns: [{ label: 'a' }],
      }),
      'column',
    );
    fireEvent.click(alignment('Right'));
    expect(onOp).not.toHaveBeenCalled();
  });

  it('authors the column’s own alignment when it differs from the cascade', () => {
    const onOp = band(
      docWith({
        type: 'table',
        row: { style: { textAlign: 'right' } },
        columns: [{ label: 'a' }],
      }),
      'column',
    );
    fireEvent.click(alignment('Left'));
    expect(onOp).toHaveBeenCalledTimes(1);
    expect(onOp).toHaveBeenCalledWith({
      op: 'setScalar',
      path: `${TABLE}.columns[0]`,
      keys: ['style', 'textAlign'],
      value: 'left',
    });
  });

  it('reverts to the cascade when the pick matches what the band would inherit', () => {
    const onOp = band(
      docWith({
        type: 'table',
        row: { style: { textAlign: 'right' } },
        columns: [{ label: 'a', style: { textAlign: 'center' } }],
      }),
      'column',
    );
    fireEvent.click(alignment('Right'));
    expect(onOp).toHaveBeenCalledWith({
      op: 'removeKey',
      path: `${TABLE}.columns[0]`,
      keys: ['style', 'textAlign'],
    });
  });

  it('dispatches nothing on mount', () => {
    const onOp = band(docWith({ type: 'table', row: { style: { color: '#c00000' } } }), 'row');
    expect(onOp).not.toHaveBeenCalled();
  });
});

describe('TableBandFields — where the value came from', () => {
  it('narrates an INHERITED value with the origin line', () => {
    band(docWith({ type: 'table', style: { color: '#00aa00' } }), 'row');
    expect(screen.getByText('Inherited from the level above')).not.toBeNull();
    expect(screen.getByText('#00aa00')).not.toBeNull();
  });

  it('narrates a NAMED-STYLE value, and renders a hostile name as inert text', () => {
    const hostile = '<img src=x onerror=alert(1)>';
    band(
      docWith(
        { type: 'table', row: { styleNames: [hostile] } },
        { styles: { [hostile]: { color: '#c00000' } } },
      ),
      'row',
    );
    const line = screen.getByText(`From style "${hostile}"`);
    expect(line).not.toBeNull();
    expect(line.querySelector('img')).toBeNull();
  });

  it('narrates a `defaults.style` value', () => {
    band(docWith({ type: 'table' }, { defaults: { style: { color: '#00aa00' } } }), 'row');
    expect(originLines()).toEqual(['From document defaults']);
    expect(screen.getByText('#00aa00')).not.toBeNull();
  });

  // `textAlign`, `color` and `fontWeight` always resolve to something, and
  // nothing in the document made a value the engine starts at.
  it('says nothing about a value the engine starts at, and shows it', () => {
    band(docWith({ type: 'table' }), 'row');
    expect(originLines()).toEqual([]);
    expect(screen.queryByText('From document defaults')).toBeNull();
    expect(alignment('Left').checked).toBe(true);
    expect(chipFill('Color')).toContain('rgb(0, 0, 0)');
    for (const control of [
      screen.getByRole('group', { name: 'Text alignment' }),
      screen.getByRole('button', { name: 'Color' }),
      boldBox(),
    ]) {
      expect(described(control)).toBeNull();
    }
  });

  describe('the source of a value describes the control that shows it', () => {
    const TYPE = {
      fontFamily: 'noto-sans',
      fontSize: 12,
      fontWeight: 'bold',
      fontStyle: 'italic',
      color: '#00aa00',
      textAlign: 'right',
    };
    const controls = () => [
      screen.getByLabelText('Font family'),
      screen.getByLabelText('Font size'),
      boldBox(),
      screen.getByRole('checkbox', { name: 'Italic' }),
      screen.getByRole('button', { name: 'Color' }),
      screen.getByRole('group', { name: 'Text alignment' }),
    ];

    it.each(['header', 'row', 'column'] as const)('on every control of the %s', (owner) => {
      band(
        docWith({ type: 'table', style: { ...TYPE, verticalAlign: 'top' }, columns: [{}] }),
        owner,
        { host: { verticalAlign: 'table' }, headerFill: owner === 'header' },
      );
      const all = [...controls(), screen.getByRole('group', { name: 'Vertical alignment' })];
      expect(all.map(described)).toEqual(all.map(() => 'Inherited from the level above'));
      expect(originLines()).toEqual(all.map(() => 'Inherited from the level above'));
    });

    it('and not on a control whose value was authored HERE', () => {
      band(
        docWith({
          type: 'table',
          style: { ...TYPE, fontSize: 9 },
          row: { style: { ...TYPE, verticalAlign: 'top' } },
        }),
        'row',
        { host: { verticalAlign: 'table' } },
      );
      const all = [...controls(), screen.getByRole('group', { name: 'Vertical alignment' })];
      expect(all.map(described)).toEqual(all.map(() => null));
    });

    it('on the background a named style supplies', () => {
      band(
        docWith(
          { type: 'table', header: { styleNames: ['tint'] } },
          { styles: { tint: { backgroundColor: '#eef2ff' } } },
        ),
        'header',
        { headerFill: true },
      );
      expect(described(screen.getByRole('button', { name: 'Background' }))).toBe(
        'From style "tint"',
      );
      expect(screen.getByText('#eef2ff')).not.toBeNull();
    });
  });

  it('writes out a colour the swatch cannot show', () => {
    band(docWith({ type: 'table', style: { color: 'blue' } }), 'row');
    expect(originLines()).toEqual(['Inherited from the level above (blue)']);
  });

  it('renders no line and no hint for values authored HERE', () => {
    band(
      docWith({
        type: 'table',
        row: { style: { color: '#c00000', textAlign: 'right', fontWeight: 'bold' } },
      }),
      'row',
    );
    expect(originLines()).toEqual([]);
    expect(screen.queryByText('From document defaults')).toBeNull();
    expect(screen.queryByText('Inherited from the level above')).toBeNull();
  });

  // `#ededed` is a grey nobody wrote, so the swatch shows it and names it, but no
  // place in the document made it.
  it('shows the fill the engine gives the header band, with no source', () => {
    band(docWith({ type: 'table' }), 'header', { headerFill: true });
    expect(screen.getByText('#ededed')).not.toBeNull();
    expect(chipFill('Background')).toContain('rgb(237, 237, 237)');
    expect(originLines()).toEqual([]);
  });

  // `backgroundColor` reaches no ANCESTOR layer, but a named style is not an
  // ancestor — `namedValue` runs ahead of the inherited gate, so a band whose
  // `styleNames` carry a fill really does render one, and it needs saying.
  it('narrates a background a NAMED STYLE supplies', () => {
    band(
      docWith(
        { type: 'table', row: { styleNames: ['tint'] } },
        { styles: { tint: { backgroundColor: '#eef2ff' } } },
      ),
      'row',
    );
    expect(originLines()).toEqual(['From style "tint"']);
  });

  // Paint order is not a cascade: the row band draws beneath a cell, but
  // `backgroundColor` does not flow, so the panel must claim nothing.
  it('claims no cascade for a background the table or row band carries', () => {
    band(
      docWith({
        type: 'table',
        style: { backgroundColor: '#eeeeee' },
        row: { style: { backgroundColor: '#dddddd' } },
        columns: [{ label: 'a' }],
      }),
      'column',
    );
    // jsdom's CSSOM normalizes an inline colour to `rgb(...)`, so asserting the
    // absence of a HEX string here would pass whatever the component did. The
    // swatch must paint nothing at all.
    expect(chipFill('Background')).not.toContain('rgb(221, 221, 221)');
    expect(chipFill('Background')).not.toContain('rgb(238, 238, 238)');
    expect(chipFill('Background')).not.toMatch(/background-color:\s*\S/);
    // …and no origin line claiming one either. The fixture authors nothing that
    // inherits, so a line here could only be a background pretending to.
    expect(originLines()).toEqual([]);
  });
});

describe('TableBandFields — a hostile document degrades', () => {
  it('renders unset controls over a band that is not a map, and authors nothing', () => {
    const onOp = band(docWith({ type: 'table', row: 'nope' }), 'row');
    expect(boldBox().checked).toBe(false);
    expect(alignment('Left').checked).toBe(true);
    expect(onOp).not.toHaveBeenCalled();
  });

  it('never lets a hostile colour become CSS, and keeps the control clearable', () => {
    const hostile = `javascript:alert(1)${'x'.repeat(200)}`;
    const onOp = band(docWith({ type: 'table', row: { style: { color: hostile } } }), 'row');
    expect(chipFill('Color')).not.toContain('javascript:');
    fireEvent.click(screen.getByRole('button', { name: 'Color' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Clear' }));
    expect(onOp).toHaveBeenCalledWith({
      op: 'removeKey',
      path: TABLE,
      keys: ['row', 'style', 'color'],
    });
  });
});

// The four controls past the original four — font family, size, italic and
// (where the host says it reaches the page) vertical alignment — ride the same
// cascade-effective display and minimal-wire ops as the rest.
describe('TableBandFields — type face, italic and vertical alignment', () => {
  const TYPED = {
    type: 'table',
    style: { fontFamily: 'noto-sans', fontSize: 10, fontStyle: 'italic' },
  };

  it('leads with the family and size the band RESOLVES to, in Google toolbar order', () => {
    band(docWith(TYPED), 'row');
    const family = screen.getByLabelText('Font family') as HTMLInputElement;
    const size = screen.getByLabelText('Font size') as HTMLInputElement;
    expect(family.value).toBe('noto-sans');
    expect(size.value).toBe('10');
    const order = [
      family,
      size,
      screen.getByRole('checkbox', { name: 'Bold' }),
      screen.getByRole('checkbox', { name: 'Italic' }),
      screen.getByRole('button', { name: /^Color/ }),
      screen.getByRole('button', { name: /^Background/ }),
      screen.getByRole('radio', { name: 'Left' }),
    ];
    for (let i = 1; i < order.length; i++) {
      // DOCUMENT_POSITION_FOLLOWING: each control comes after the one before.
      expect(order[i - 1].compareDocumentPosition(order[i]) & 4).toBe(4);
    }
  });

  it('authors a family at the band’s own keys, and nothing on an unchanged blur', () => {
    const onOp = band(docWith(TYPED), 'header', { host: { fontFamilies: ['serif-jp'] } });
    const family = screen.getByLabelText('Font family');
    fireEvent.blur(family, { target: { value: 'noto-sans' } });
    expect(onOp).not.toHaveBeenCalled();
    fireEvent.blur(family, { target: { value: 'serif-jp' } });
    expect(onOp).toHaveBeenCalledWith({
      op: 'setScalar',
      path: TABLE,
      keys: ['header', 'style', 'fontFamily'],
      value: 'serif-jp',
    });
    // The host's families are the combo's suggestions.
    expect(document.querySelector('datalist option')?.getAttribute('value')).toBe('serif-jp');
  });

  it('steps the size from the RESOLVED value and authors a typed one', () => {
    const onOp = band(docWith(TYPED), 'row');
    fireEvent.click(screen.getByRole('button', { name: 'Increase Font size' }));
    expect(onOp).toHaveBeenLastCalledWith({
      op: 'setScalar',
      path: TABLE,
      keys: ['row', 'style', 'fontSize'],
      value: 11,
    });
    fireEvent.blur(screen.getByLabelText('Font size'), { target: { value: '8' } });
    expect(onOp).toHaveBeenLastCalledWith({
      op: 'setScalar',
      path: TABLE,
      keys: ['row', 'style', 'fontSize'],
      value: 8,
    });
  });

  it('checks Italic from the cascade and authors the override that turns it off', () => {
    const onOp = band(docWith(TYPED), 'row');
    const italic = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Italic' });
    expect(italic.checked).toBe(true);
    fireEvent.click(italic);
    expect(onOp).toHaveBeenCalledWith({
      op: 'setScalar',
      path: TABLE,
      keys: ['row', 'style', 'fontStyle'],
      value: 'normal',
    });
  });

  it('authors italic ON where nothing gives it', () => {
    const onOp = band(docWith({ type: 'table' }), 'column');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Italic' }));
    expect(onOp).toHaveBeenCalledWith({
      op: 'setScalar',
      path: `${TABLE}.columns[0]`,
      keys: ['style', 'fontStyle'],
      value: 'italic',
    });
  });

  it('offers vertical alignment only where the host says it reaches the page', () => {
    band(docWith({ type: 'table' }), 'row');
    expect(screen.queryByRole('group', { name: 'Vertical alignment' })).toBeNull();
    cleanup();
    band(docWith({ type: 'table' }), 'header', { host: { verticalAlign: 'table' } });
    expect(screen.getByRole('group', { name: 'Vertical alignment' })).toBeTruthy();
  });

  it('reads an unset vertical alignment as MIDDLE — a table row’s default — and authors only a change', () => {
    const onOp = band(docWith({ type: 'table' }), 'header', { host: { verticalAlign: 'table' } });
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Middle' }).checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Top' }));
    expect(onOp).toHaveBeenCalledWith({
      op: 'setScalar',
      path: TABLE,
      keys: ['header', 'style', 'verticalAlign'],
      value: 'top',
    });
  });

  it('reverts an authored vertical alignment by re-picking the default', () => {
    const onOp = band(
      docWith({ type: 'table', header: { style: { verticalAlign: 'bottom' } } }),
      'header',
      { host: { verticalAlign: 'table' } },
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Middle' }));
    expect(onOp).toHaveBeenCalledWith({
      op: 'removeKey',
      path: TABLE,
      keys: ['header', 'style', 'verticalAlign'],
    });
  });

  it('shows a column the body band’s vertical alignment, and authors a pick away from it', () => {
    // The engine falls a body cell back to its band, so a column over a `top`
    // band renders `top`. Re-picking the table default must AUTHOR `middle`:
    // read as the plain cascade, `middle` would look like the value already in
    // force and the click would author nothing.
    const onOp = band(
      docWith({ type: 'table', row: { style: { verticalAlign: 'top' } }, columns: [{}] }),
      'column',
      { host: { verticalAlign: 'table' } },
    );
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Top' }).checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Middle' }));
    expect(onOp).toHaveBeenCalledWith({
      op: 'setScalar',
      path: `${TABLE}.columns[0]`,
      keys: ['style', 'verticalAlign'],
      value: 'middle',
    });
  });

  it('shows a column its OWN value where the engine does not fall back through the table', () => {
    // An engine with the header key but not the body key reads a body cell from
    // its column alone: showing the band's `top` as inherited would state a
    // value the page does not render, and picking `Top` would author nothing.
    const onOp = band(
      docWith({ type: 'table', row: { style: { verticalAlign: 'top' } }, columns: [{}] }),
      'column',
      { host: { verticalAlign: 'own' } },
    );
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Middle' }).checked).toBe(true);
    expect(screen.queryByText(/Inherited/)).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Top' }));
    expect(onOp).toHaveBeenCalledWith({
      op: 'setScalar',
      path: `${TABLE}.columns[0]`,
      keys: ['style', 'verticalAlign'],
      value: 'top',
    });
  });

  it('maps the engine’s two keys onto how each host offers vertical alignment', () => {
    const header = 'table.header.style.verticalAlign';
    const body = 'table.style.verticalAlign';
    expect(headerValignHost([header, body])).toBe('table');
    expect(headerValignHost([header])).toBe('own');
    expect(headerValignHost([body])).toBe(false);
    expect(bodyValignHost([header, body])).toBe('table');
    expect(bodyValignHost([header])).toBe(false);
    // No capability list at all is the embed with no engine answer yet: offer.
    expect(headerValignHost(undefined)).toBe('table');
    expect(bodyValignHost(undefined)).toBe('table');
  });

  it('shows the body band the table’s vertical alignment, with where it came from', () => {
    band(docWith({ type: 'table', style: { verticalAlign: 'bottom' } }), 'row', {
      host: { verticalAlign: 'table' },
    });
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Bottom' }).checked).toBe(true);
    expect(screen.getByText(/Inherited/)).toBeTruthy();
  });

  it('withholds the background where the host says a fill paints nothing', () => {
    band(docWith({ type: 'table' }), 'column', { host: { fill: false } });
    expect(screen.queryByText('Background')).toBeNull();
    expect(screen.getByText('Color')).toBeTruthy();
  });
});

describe('TableBandFields — labels and typed values', () => {
  it('labels the alignment controls and names the units a size takes', () => {
    band(docWith({ type: 'table' }), 'row', { host: { verticalAlign: 'own' } });
    expect(screen.getByText('Text alignment', { selector: 'span' })).toBeTruthy();
    expect(screen.getByText('Vertical alignment', { selector: 'span' })).toBeTruthy();
    expect(screen.queryByText('mm, cm, in too')).toBeNull();
    cleanup();
    band(docWith({ type: 'table', style: { fontSize: 9 } }), 'row');
    expect(screen.getByText('mm, cm, in too')).toBeTruthy();
  });

  it('has nothing to step a relative size from', () => {
    band(docWith({ type: 'table', style: { fontSize: '2em' } }), 'row');
    const button = screen.getByRole('button', { name: 'Increase Font size' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it('steps a size down to the smallest one the engine takes', () => {
    const onOp = band(docWith({ type: 'table', style: { fontSize: 1 } }), 'row');
    const down = screen.getByRole<HTMLButtonElement>('button', { name: 'Decrease Font size' });
    expect(down.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Increase Font size' }));
    expect(onOp).toHaveBeenLastCalledWith({
      op: 'setScalar',
      path: TABLE,
      keys: ['row', 'style', 'fontSize'],
      value: 2,
    });
  });

  it('steps a size over the largest one down from the largest', () => {
    const onOp = band(docWith({ type: 'table', style: { fontSize: 20000 } }), 'row');
    const up = screen.getByRole<HTMLButtonElement>('button', { name: 'Increase Font size' });
    expect(up.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Font size' }));
    expect(onOp).toHaveBeenLastCalledWith({
      op: 'setScalar',
      path: TABLE,
      keys: ['row', 'style', 'fontSize'],
      value: 999,
    });
  });

  it('writes a font family of digits as text', () => {
    const onOp = band(docWith({ type: 'table' }), 'row');
    fireEvent.blur(screen.getByLabelText('Font family'), { target: { value: '12' } });
    expect(onOp).toHaveBeenCalledWith({
      op: 'setScalar',
      path: TABLE,
      keys: ['row', 'style', 'fontFamily'],
      value: '12',
    });
  });
});
