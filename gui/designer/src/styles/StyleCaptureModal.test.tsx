import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EditorController } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { releaseCatalog, restoreCatalog, shapeKey } from '../testkit/catalogRelease';
import { StyleCaptureModal } from './StyleCaptureModal';
import type { StyleRef, StyleUsage } from './usage';

const PATH = 'sections.body.items[0]';

/** A stub controller — the modal only ever calls `applyAll` (all read data is
 * passed in as props), so the rest are inert. */
function stubController(overrides: Partial<EditorController> = {}): EditorController {
  return {
    text: '',
    revision: 0,
    selection: null,
    canUndo: false,
    canRedo: false,
    apply: vi.fn(() => ({ ok: true as const })),
    applyAll: vi.fn(() => ({ ok: true as const })),
    read: vi.fn(() => undefined),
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

function usageWith(name: string, count: number): StyleUsage {
  const ref: StyleRef = { path: PATH, key: 'styleNames', names: [name], addressable: true };
  return { refs: new Map([[name, Array.from({ length: count }, () => ref)]]), truncated: false };
}

function renderCreate(
  props: {
    readonly controller?: Partial<EditorController>;
    readonly captured?: Readonly<Record<string, string | number>>;
    readonly existingNames?: readonly string[];
  } = {},
) {
  const controller = stubController(props.controller);
  const onClose = vi.fn();
  render(
    <I18nProvider locale="en">
      <StyleCaptureModal
        open
        mode="create"
        onClose={onClose}
        controller={controller}
        path={PATH}
        captured={props.captured ?? { fontWeight: 'bold', fontSize: 20 }}
        existingNames={props.existingNames ?? []}
        currentStyleNames={[]}
      />
    </I18nProvider>,
  );
  return { controller, onClose };
}

describe('StyleCaptureModal — create', () => {
  it('renders the captured props as localized text and commits the exact plan', () => {
    const { controller, onClose } = renderCreate();
    // Captured props shown as label + value text.
    expect(screen.getByText('Weight')).toBeTruthy();
    expect(screen.getByText('bold')).toBeTruthy();
    expect(screen.getByText('Font size')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Style name'), { target: { value: 'Title' } });
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));

    expect(controller.applyAll).toHaveBeenCalledTimes(1);
    expect(controller.applyAll).toHaveBeenCalledWith([
      { op: 'putValue', keys: ['styles', 'Title'], value: { fontWeight: 'bold', fontSize: 20 } },
      { op: 'setStrings', path: PATH, keys: ['styleNames'], values: ['Title'] },
      { op: 'removeKey', path: PATH, keys: ['style', 'fontWeight'] },
      { op: 'removeKey', path: PATH, keys: ['style', 'fontSize'] },
    ]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows a localized refusal and dispatches nothing on a duplicate name', () => {
    const { controller, onClose } = renderCreate({ existingNames: ['Title'] });
    fireEvent.change(screen.getByLabelText('Style name'), { target: { value: 'Title' } });
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    expect(screen.getByText('That name is already in use.')).toBeTruthy();
    expect(controller.applyAll).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not commit on Enter while an IME composition is active', () => {
    const { controller } = renderCreate();
    const input = screen.getByLabelText('Style name');
    fireEvent.change(input, { target: { value: 'Title' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(controller.applyAll).not.toHaveBeenCalled();
  });

  it('commits on a plain Enter (no composition)', () => {
    const { controller } = renderCreate();
    const input = screen.getByLabelText('Style name');
    fireEvent.change(input, { target: { value: 'Title' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(controller.applyAll).toHaveBeenCalledTimes(1);
  });

  it('ignores a non-Enter key', () => {
    const { controller } = renderCreate();
    const input = screen.getByLabelText('Style name');
    fireEvent.change(input, { target: { value: 'Title' } });
    fireEvent.keyDown(input, { key: 'a' });
    expect(controller.applyAll).not.toHaveBeenCalled();
  });

  it('fires onClose from the × close button (wiring, not unmount)', () => {
    const { onClose } = renderCreate();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('fires onClose on Escape', () => {
    // Backdrop-click close is the same Headless UI `onClose` wiring; jsdom
    // cannot synthesize its outside-click detection (the Modal primitive's own
    // tests pin × + Escape for the same reason).
    const { onClose } = renderCreate();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders hostile captured values as inert text, styling only via the CSSOM', () => {
    renderCreate({ captured: { color: 'red;background:url(x)', fontFamily: '<img src=x>' } });
    // The raw value appears as escaped text, and no live element was minted.
    expect(screen.getByText('red;background:url(x)')).toBeTruthy();
    expect(screen.getByText('<img src=x>')).toBeTruthy();
    expect(document.querySelector('img')).toBeNull();
  });

  it.each([
    ['aliased', 'Nothing was changed: this shares a value with another part through a YAML alias.'],
    ['key_not_found', 'Nothing was changed: the document did not accept this edit.'],
  ] as const)(
    'stays open with the name and says why, when the document refuses: %s',
    (code, sentence) => {
      const applyAll = vi.fn<EditorController['applyAll']>(() => ({
        ok: false,
        error: { code, message: 'refused' },
        index: 0,
      }));
      const { onClose } = renderCreate({ controller: { applyAll } });
      const name = screen.getByLabelText('Style name') as HTMLInputElement;
      expect(name.value).toBe('');
      fireEvent.change(name, { target: { value: 'Title' } });
      fireEvent.click(screen.getByRole('button', { name: 'Register' }));
      expect(applyAll).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('status').textContent).toBe(sentence);
      expect(onClose).not.toHaveBeenCalled();
      expect(name.value).toBe('Title');
    },
  );
});

function renderUpdate(
  props: {
    readonly controller?: Partial<EditorController>;
    readonly usage?: StyleUsage | null;
    readonly targetName?: string;
  } = {},
) {
  const controller = stubController(props.controller);
  const targetName = props.targetName ?? 'base';
  const onClose = vi.fn();
  render(
    <I18nProvider locale="en">
      <StyleCaptureModal
        open
        mode="update"
        onClose={onClose}
        controller={controller}
        path={PATH}
        captured={{ color: '#222222' }}
        existingNames={[targetName]}
        currentStyleNames={[targetName]}
        targetName={targetName}
        usage={props.usage === undefined ? usageWith(targetName, 2) : props.usage}
      />
    </I18nProvider>,
  );
  return { controller, onClose };
}

describe('StyleCaptureModal — update', () => {
  it('names the target, shows the ICU impact count, and commits the update ops', () => {
    const { controller, onClose } = renderUpdate();
    // The HIG pair: the dialog is titled with the label that opened it
    // (`styleCapture.updateFrom`) minus its ellipsis, name included — which is
    // why the body no longer repeats the name on a line of its own.
    expect(screen.getByRole('heading', { name: 'Update "base" to match selection' })).toBeTruthy();
    expect(screen.queryByText('Update the style "base"')).toBeNull();
    expect(screen.getByText('Affects 2 places')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    expect(controller.applyAll).toHaveBeenCalledWith([
      { op: 'setScalar', keys: ['styles', 'base', 'color'], value: '#222222' },
      { op: 'removeKey', path: PATH, keys: ['style', 'color'] },
    ]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('switches to the create form on "save as new style" without dispatching', () => {
    const { controller } = renderUpdate();
    fireEvent.click(screen.getByRole('button', { name: 'Save as new style' }));
    // The name input (create form) is now present; nothing was applied.
    expect(screen.getByLabelText('Style name')).toBeTruthy();
    expect(controller.applyAll).not.toHaveBeenCalled();
  });

  it('dispatches nothing on cancel', () => {
    const { controller, onClose } = renderUpdate();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(controller.applyAll).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders a hostile style name in the title as inert text', () => {
    // A style name is document-derived — an attacker string — and the title is
    // a NEW place it reaches. `formatMessage` never re-scans an interpolated
    // arg, and `DialogTitle` takes a text child, so markup, a second
    // placeholder and an unbalanced brace all land verbatim.
    renderUpdate({ targetName: '<img src=x>{name}{{' });
    expect(
      screen.getByRole('heading', { name: 'Update "<img src=x>{name}{{" to match selection' }),
    ).toBeTruthy();
    expect(document.querySelector('img')).toBeNull();
  });

  it('omits the impact line when usage is null', () => {
    renderUpdate({ usage: null });
    expect(screen.queryByText(/Affects/)).toBeNull();
  });

  it('omits the impact line when the count is zero', () => {
    renderUpdate({ usage: usageWith('base', 0) });
    expect(screen.queryByText(/Affects/)).toBeNull();
  });

  it('treats a usage index without the target as zero impact', () => {
    renderUpdate({ usage: { refs: new Map(), truncated: false } });
    expect(screen.queryByText(/Affects/)).toBeNull();
  });

  it('stays open and says why, when the document refuses the update', () => {
    const applyAll = vi.fn<EditorController['applyAll']>(() => ({
      ok: false,
      error: { code: 'aliased', message: 'refused' },
      index: 0,
    }));
    const { onClose } = renderUpdate({ controller: { applyAll } });
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    expect(applyAll).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toBe(
      'Nothing was changed: this shares a value with another part through a YAML alias.',
    );
    expect(onClose).not.toHaveBeenCalled();
  });
});

// The RENDERED counterpart to `ui/actionConvention.test.ts`: that gate reads the
// SOURCE and proves each footer names exactly one primary, which is a claim
// about the JSX. This proves the prop actually reaches the DOM on THIS dialog's
// confirming action — Material 3's emphasis hierarchy is only real once the
// element carries it. `data-variant` is the documented hook; never assert the
// utility classes.
describe('StyleCaptureModal — emphasis (Material 3: one primary per screen)', () => {
  it('paints its confirming action as the primary, and its dismissal as a peer', () => {
    renderCreate();
    expect(screen.getByRole('button', { name: 'Register' }).dataset.variant).toBe('primary');
    cleanup();
    // This component renders TWO footers; the source gate ranks each, so each
    // needs its own rendered proof.
    renderUpdate();
    expect(screen.getByRole('button', { name: 'Update' }).dataset.variant).toBe('primary');
    expect(screen.getByRole('button', { name: 'Save as new style' }).dataset.variant).toBe(
      'default',
    );
  });
});

describe('StyleCaptureModal and the key catalog', () => {
  afterEach(restoreCatalog);

  it('refuses a style past the number the engine reads, and says the number', () => {
    releaseCatalog(shapeKey('Template', 'styles'), 'maxProperties', 1);
    const { controller } = renderCreate({ existingNames: ['Title'] });
    fireEvent.change(screen.getByLabelText('Style name'), { target: { value: 'Total' } });
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    expect(screen.getByText('The style limit (1) is reached.')).toBeTruthy();
    expect(controller.applyAll).not.toHaveBeenCalled();
  });
});
