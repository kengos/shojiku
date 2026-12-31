import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { EditorController } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { PageSetup } from './PageSetup';
import { PAGE_SIZE_NAMES } from './pageSizes';

function makeController(
  page: unknown,
  overrides: Partial<EditorController> = {},
): EditorController {
  return {
    text: '',
    revision: 0,
    selection: null,
    canUndo: false,
    canRedo: false,
    apply: vi.fn(() => ({ ok: true as const })),
    applyAll: vi.fn(() => ({ ok: true as const })),
    read: (path: string) => (path === 'page' ? page : undefined),
    undo: vi.fn(),
    redo: vi.fn(),
    select: vi.fn(),
    clearSelection: vi.fn(),
    setMaxBytes: vi.fn(),
    subscribe: vi.fn(() => () => {}),
    replaceDocument: vi.fn(),
    ...overrides,
  };
}

function draw(node: ReactElement, locale = 'en-US') {
  return render(<I18nProvider locale={locale}>{node}</I18nProvider>);
}

describe('PageSetup', () => {
  it("states a named size's oriented dimensions and draws no page outline", () => {
    const { container, unmount } = draw(<PageSetup controller={makeController({ size: 'A4' })} />);
    expect(screen.getByText('210 × 297 mm')).toBeTruthy();
    // The engine preview beside the form is the only picture of the page: a
    // blank outline here read as a broken preview. The only SVGs left are the
    // steppers' icons, each inside its button.
    const drawings = [...container.querySelectorAll('svg')].filter((svg) => !svg.closest('button'));
    expect(drawings).toEqual([]);
    expect(container.querySelector('figure')).toBeNull();
    unmount();
    draw(<PageSetup controller={makeController({ size: 'A4', orientation: 'landscape' })} />);
    expect(screen.getByText('297 × 210 mm')).toBeTruthy();
  });

  it('shows no dimension line for a custom size, whose inputs carry the numbers', () => {
    const { container } = draw(
      <PageSetup controller={makeController({ size: { w: '80mm', h: '220mm' } })} />,
    );
    expect(container.textContent).not.toContain('×');
    expect(container.querySelector('p')).toBeNull();
  });

  it('has its heading unless the host shows one of its own', () => {
    const { unmount } = draw(<PageSetup controller={makeController(undefined)} />);
    expect(screen.getByRole('heading', { name: 'Page setup' })).toBeTruthy();
    unmount();
    draw(<PageSetup controller={makeController(undefined)} titled={false} />);
    expect(screen.queryByRole('heading', { name: 'Page setup' })).toBeNull();
  });

  it('defaults to A4 portrait with the locale-preferred size group', () => {
    const { container } = draw(<PageSetup controller={makeController(undefined)} />);
    expect((screen.getByLabelText('Size') as HTMLSelectElement).value).toBe('A4');
    expect((screen.getByLabelText('Orientation') as HTMLSelectElement).value).toBe('');
    // en-US leads its group with Letter (the registry's region-preferred order).
    const group = container.querySelector('optgroup[label="Common sizes"]');
    expect(group?.querySelector('option')?.getAttribute('value')).toBe('Letter');
    // No custom row while a named size is selected.
    expect(screen.queryByLabelText('Unit')).toBeNull();
  });

  it('omits the locale group for an unrecognized locale', () => {
    const { container } = draw(<PageSetup controller={makeController(undefined)} />, 'de-DE');
    expect(container.querySelector('optgroup[label="Common sizes"]')).toBeNull();
    // The full engine list is always present — under the "other sizes" heading,
    // which is what the second group holds once the common ones are hoisted out
    // of it (with no common group, "other" is simply everything).
    expect(container.querySelector('optgroup[label="Other sizes"]')).not.toBeNull();
  });

  it('surfaces an unknown loaded size as its own option', () => {
    const { container } = draw(<PageSetup controller={makeController({ size: 'B6' })} />);
    const select = screen.getByLabelText('Size') as HTMLSelectElement;
    expect(select.value).toBe('B6');
    // The unknown name is its own option, and there is no dimension line to
    // repeat it: the select already says B6. (Its label IS the bare name, so a
    // line would add a second 'B6', not a '×'.)
    expect(screen.queryAllByText('B6')).toHaveLength(1);
    expect(container.querySelector('select option[value="B6"]')).not.toBeNull();
  });

  it('dispatches a size-select change as a batch', () => {
    const controller = makeController(undefined);
    draw(<PageSetup controller={controller} />);
    fireEvent.change(screen.getByLabelText('Size'), { target: { value: 'Letter' } });
    expect(controller.applyAll).toHaveBeenCalledWith([
      { op: 'setScalar', keys: ['page', 'size'], value: 'Letter' },
    ]);
  });

  it('switches to a custom size through the sentinel option', () => {
    const controller = makeController(undefined);
    draw(<PageSetup controller={controller} />);
    fireEvent.change(screen.getByLabelText('Size'), { target: { value: 'custom' } });
    expect(controller.applyAll).toHaveBeenCalledWith([
      { op: 'setScalar', keys: ['page', 'size', 'w'], value: '210mm' },
      { op: 'setScalar', keys: ['page', 'size', 'h'], value: '297mm' },
    ]);
  });

  it('renders the custom inputs and no orientation in custom mode', () => {
    draw(<PageSetup controller={makeController({ size: { w: '8.5in', h: '13in' } })} />);
    expect((screen.getByLabelText('Width') as HTMLInputElement).value).toBe('8.5');
    expect((screen.getByLabelText('Height') as HTMLInputElement).value).toBe('13');
    expect((screen.getByLabelText('Unit') as HTMLSelectElement).value).toBe('in');
    expect(screen.queryByLabelText('Orientation')).toBeNull();
  });

  it('commits a custom dimension on blur', () => {
    const controller = makeController({ size: { w: '8.5in', h: '13in' } });
    draw(<PageSetup controller={controller} />);
    fireEvent.blur(screen.getByLabelText('Width'), { target: { value: '9' } });
    expect(controller.apply).toHaveBeenCalledWith({
      op: 'setScalar',
      keys: ['page', 'size', 'w'],
      value: '9in',
    });
  });

  it('writes no paper larger than the engine takes, by an entry or by another unit', () => {
    const controller = makeController({ size: { w: '100pt', h: '14400pt' } });
    draw(<PageSetup controller={controller} />);
    fireEvent.blur(screen.getByLabelText('Width'), { target: { value: '20000' } });
    expect(controller.apply).not.toHaveBeenCalled();
    expect((screen.getByLabelText('Width') as HTMLInputElement).value).toBe('100');
    fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'mm' } });
    expect(controller.applyAll).toHaveBeenCalledWith([]);
    expect((screen.getByLabelText('Unit') as HTMLSelectElement).value).toBe('pt');
  });

  it('commits the height dimension on blur', () => {
    const controller = makeController({ size: { w: '8.5in', h: '13in' } });
    draw(<PageSetup controller={controller} />);
    fireEvent.blur(screen.getByLabelText('Height'), { target: { value: '14' } });
    expect(controller.apply).toHaveBeenCalledWith({
      op: 'setScalar',
      keys: ['page', 'size', 'h'],
      value: '14in',
    });
  });

  it('dispatches nothing on a blur that did not change the value', () => {
    // The displayed numeral can be a converted view of a mixed-unit wire value;
    // a tab-through must never rewrite the authored form.
    const controller = makeController({ size: { w: '8.5in', h: '200mm' } });
    draw(<PageSetup controller={controller} />);
    fireEvent.blur(screen.getByLabelText('Width'), { target: { value: '8.5' } });
    fireEvent.blur(screen.getByLabelText('Height'), { target: { value: '7.87' } });
    expect(controller.apply).not.toHaveBeenCalled();
  });

  it('dispatches nothing when a custom dimension is cleared to an invalid value', () => {
    const controller = makeController({ size: { w: '8.5in', h: '13in' } });
    draw(<PageSetup controller={controller} />);
    fireEvent.blur(screen.getByLabelText('Width'), { target: { value: '' } });
    expect(controller.apply).not.toHaveBeenCalled();
    // …and the emptied field goes back to the authored width rather than
    // sitting blank over a page that is still 8.5in wide.
    expect((screen.getByLabelText('Width') as HTMLInputElement).value).toBe('8.5');
  });

  it('reinterprets both dimensions when the unit changes', () => {
    const controller = makeController({ size: { w: '1in', h: '2in' } });
    draw(<PageSetup controller={controller} />);
    fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'pt' } });
    expect(controller.applyAll).toHaveBeenCalledWith([
      { op: 'setScalar', keys: ['page', 'size', 'w'], value: '72pt' },
      { op: 'setScalar', keys: ['page', 'size', 'h'], value: '144pt' },
    ]);
  });
});

describe('PageSetup — the size list offers each size exactly once', () => {
  /** Every `<option>` value in the size select, groups flattened. */
  function sizeOptions(container: HTMLElement): string[] {
    const select = screen.getByLabelText('Size') as HTMLSelectElement;
    void container;
    return Array.from(select.querySelectorAll('option'), (o) => o.getAttribute('value') ?? '');
  }

  it('lists a locale-preferred size ONCE, not in both groups', () => {
    // The two groups used to overlap: an en-US user saw `Letter` under "Common
    // sizes" and again under "All sizes", with nothing to tell the two entries
    // apart — a worse answer to "which do I pick" than a shorter second list.
    const { container } = draw(<PageSetup controller={makeController(undefined)} />, 'en-US');
    const values = sizeOptions(container);
    expect(values.filter((v) => v === 'Letter')).toEqual(['Letter']);
    expect(values.filter((v) => v === 'A4')).toEqual(['A4']);
  });

  it('drops no size from the list while deduplicating', () => {
    // The dedup removes a DUPLICATE, never a choice: everything the registry
    // knows is still reachable, plus the custom entry.
    const { container } = draw(<PageSetup controller={makeController(undefined)} />, 'en-US');
    const values = sizeOptions(container);
    for (const name of PAGE_SIZE_NAMES) {
      expect(values, name).toContain(name);
    }
    expect(new Set(values).size).toBe(values.length);
  });

  it('lists the custom size once while the paper is one', () => {
    const { container } = draw(
      <PageSetup controller={makeController({ size: { w: '80mm', h: '220mm' } })} />,
    );
    expect(sizeOptions(container).filter((value) => value === 'custom')).toEqual(['custom']);
  });

  it('has no heading without a size under it', () => {
    // Both sizes an older engine has are among those en-US prefers.
    const { container } = draw(
      <PageSetup controller={makeController(undefined)} capabilities={[]} />,
      'en-US',
    );
    expect(sizeOptions(container)).toEqual(['Letter', 'A4', 'custom']);
    expect(container.querySelector('optgroup[label="Common sizes"]')).not.toBeNull();
    expect(container.querySelector('optgroup[label="Other sizes"]')).toBeNull();
  });

  it('offers a single ungrouped list for a locale with no preferred sizes', () => {
    const { container } = draw(<PageSetup controller={makeController(undefined)} />, 'zz');
    expect(container.querySelector('optgroup[label="Common sizes"]')).toBeNull();
    const values = sizeOptions(container);
    expect(new Set(values).size).toBe(values.length);
    for (const name of PAGE_SIZE_NAMES) {
      expect(values, name).toContain(name);
    }
  });
});

// The two custom-dimension inputs are hand-rolled (they carry their own unit
// select), so each needed the reseed wiring individually.

describe('PageSetup custom dimension refusal snap-back', () => {
  const CUSTOM = { size: { w: '8.5in', h: '13in' } };

  for (const typed of ['abc', '-3', '']) {
    it(`snaps the width back and authors nothing for ${JSON.stringify(typed)}`, () => {
      const controller = makeController(CUSTOM);
      draw(<PageSetup controller={controller} />);
      const width = () => screen.getByLabelText('Width') as HTMLInputElement;
      fireEvent.blur(width(), { target: { value: typed } });
      expect(controller.apply).not.toHaveBeenCalled();
      expect(width().value).toBe('8.5');
    });

    it(`snaps the height back and authors nothing for ${JSON.stringify(typed)}`, () => {
      const controller = makeController(CUSTOM);
      draw(<PageSetup controller={controller} />);
      const height = () => screen.getByLabelText('Height') as HTMLInputElement;
      fireEvent.blur(height(), { target: { value: typed } });
      expect(controller.apply).not.toHaveBeenCalled();
      expect(height().value).toBe('13');
    });
  }

  it('reseeds ONE dimension without disturbing the other', () => {
    const controller = makeController(CUSTOM);
    draw(<PageSetup controller={controller} />);
    const height = screen.getByLabelText('Height') as HTMLInputElement;
    fireEvent.change(height, { target: { value: '19' } });
    fireEvent.blur(screen.getByLabelText('Width'), { target: { value: 'abc' } });
    expect((screen.getByLabelText('Width') as HTMLInputElement).value).toBe('8.5');
    expect((screen.getByLabelText('Height') as HTMLInputElement).value).toBe('19');
  });

  it('leaves both inputs in place on an unchanged tab-through', () => {
    // The mixed-unit case the existing test guards, now also asserting that
    // the nodes survive: a remount here would drop focus on every tab.
    const controller = makeController({ size: { w: '8.5in', h: '200mm' } });
    draw(<PageSetup controller={controller} />);
    const width = screen.getByLabelText('Width');
    fireEvent.blur(width, { target: { value: '8.5' } });
    expect(screen.getByLabelText('Width')).toBe(width);
    expect(controller.apply).not.toHaveBeenCalled();
  });
});

// The custom dimensions' ▲▼. `PageSetup` renders three steppers in custom mode
// (width, height, and the margin editor's all-sides field), so each query is
// scoped to the block that owns the named input rather than indexing a flat
// `getAllByLabelText`, which would silently follow a reordering.
describe('PageSetup custom dimension steppers', () => {
  const custom = { size: { w: '210mm', h: '297mm' } };

  function step(label: string, direction: 'Increase' | 'Decrease'): HTMLElement {
    const field = screen.getByLabelText(label).closest('span.mb-2');
    if (field === null) {
      throw new Error(`no stepper block around ${label}`);
    }
    return within(field as HTMLElement).getByLabelText(`${direction} ${label}`);
  }

  it('steps the width by one of the displayed unit, as ONE op', () => {
    const controller = makeController(custom);
    draw(<PageSetup controller={controller} />);
    fireEvent.click(step('Width', 'Increase'));
    expect(controller.apply).toHaveBeenCalledTimes(1);
    expect(controller.apply).toHaveBeenCalledWith({
      op: 'setScalar',
      keys: ['page', 'size', 'w'],
      value: '211mm',
    });
  });

  it('steps the HEIGHT from its own buttons, not the width', () => {
    const controller = makeController(custom);
    draw(<PageSetup controller={controller} />);
    fireEvent.click(step('Height', 'Decrease'));
    expect(controller.apply).toHaveBeenCalledTimes(1);
    expect(controller.apply).toHaveBeenCalledWith({
      op: 'setScalar',
      keys: ['page', 'size', 'h'],
      value: '296mm',
    });
  });

  it('withholds a button that would leave the range of the engine', () => {
    draw(<PageSetup controller={makeController({ size: { w: '14400pt', h: '1pt' } })} />);
    const disabled = (label: string, direction: 'Increase' | 'Decrease') =>
      (step(label, direction) as HTMLButtonElement).disabled;
    expect([disabled('Width', 'Increase'), disabled('Width', 'Decrease')]).toEqual([true, false]);
    expect([disabled('Height', 'Increase'), disabled('Height', 'Decrease')]).toEqual([false, true]);
  });

  it('withholds the buttons on a dimension the wire left unreadable', () => {
    // An unparseable `w` seeds an empty field: `composeDimension` refuses it, so
    // offering the buttons would offer a control that cannot author anything.
    const controller = makeController({ size: { w: 'wide', h: '297mm' } });
    draw(<PageSetup controller={controller} />);
    expect((step('Width', 'Increase') as HTMLButtonElement).disabled).toBe(true);
    expect((step('Height', 'Increase') as HTMLButtonElement).disabled).toBe(false);
  });
});

// The numeric soft keyboard the stepper absorption took away. These
// three fields' builders (`composeDimension`, `uniformMarginOp`) each refuse a
// unit outright, so a decimal keypad can type every value they accept; the
// stepper withholds `inputMode` by default because most of its call sites take
// length strings it cannot.
describe('the page-setup numerals opt into a numeric keyboard', () => {
  it('marks width, height and the all-sides margin as decimal', () => {
    draw(<PageSetup controller={makeController({ size: { w: '210mm', h: '297mm' } })} />);
    for (const label of ['Width', 'Height', 'All sides']) {
      expect(screen.getByLabelText(label).getAttribute('inputmode')).toBe('decimal');
    }
  });

  it('leaves the PER-SIDE margins alone — those carry their unit verbatim', () => {
    draw(<PageSetup controller={makeController({ margin: { top: '12mm' } })} />);
    expect(screen.getByLabelText('Top').getAttribute('inputmode')).toBeNull();
  });
});
