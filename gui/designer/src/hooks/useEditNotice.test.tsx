// Tests for hooks/useEditNotice.ts: which refused edits leave a notice and when
// it goes, then where the Designer shows it — the canvas topbar, and above a
// fullscreen view, which covers that bar.
import type { Op, OpError } from '@shojiku/designer-core';
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MAX_DEFS_EDITS } from '../data/defsPlan';
import { useEditor } from '../editor/useEditor';
import type { FormatOpPlan } from '../formats/plan';
import { deleteFormatOps, renameFormatOps } from '../formats/refOps';
import { buildFormatUsage } from '../formats/usage';
import { outcomeStacked } from '../testkit/fixtures';
import { draw, makeTransport, pickMenu } from '../testkit/harness';
import { useEditNotice } from './useEditNotice';

const ITEMS = 'sections.body.items';
const SHARED = [
  'formats:',
  '  stamp: &f { type: date, pattern: "yyyy" }',
  '  other: *f',
  'sections:',
  '  body:',
  '    type: flow',
  '    items:',
  '      - { type: text, text: first, style: &s { fontSize: 12 } }',
  '      - { type: text, text: second, style: *s }',
  '',
].join('\n');

const ALIASED = 'edit.notice.aliased';
const SENTENCE = 'Nothing was changed: this shares a value with another part through a YAML alias.';

/** The second item gives the name of the anchor it uses to a map of its own. */
const REUSED = SHARED.replace('style: *s }', 'style: *s, box: &s { w: 1 } }');

/** The second item takes its `data:` and its `style:` from the first. */
const USER = [
  'formats:',
  '  stamp: { type: date, pattern: "yyyy" }',
  'sections:',
  '  body:',
  '    type: flow',
  '    items:',
  '      - { type: text, data: &d { key: due, format: stamp }, style: &s { fontSize: 12 } }',
  '      - { type: text, data: *d, style: *s }',
  '',
].join('\n');

function mount(source = SHARED) {
  return renderHook(() => {
    const editor = useEditor(source);
    return { editor, notice: useEditNotice(editor) };
  });
}

describe('useEditNotice', () => {
  it.each<[string, Op, string?]>([
    ['deleting an item', { op: 'removeItem', path: ITEMS, index: 0 }],
    ['moving an item', { op: 'moveItem', path: ITEMS, from: 0, to: 1 }],
    ['duplicating an item', { op: 'duplicateItem', path: ITEMS, index: 1 }, REUSED],
    ['clearing a value', { op: 'removeKey', path: `${ITEMS}[0]`, keys: ['style'] }],
    ['deleting a format', { op: 'removeKey', keys: ['formats', 'stamp'] }],
  ])('names the alias when it refuses %s, alone or in a batch', (_what, op, source = SHARED) => {
    for (const send of ['apply', 'applyAll'] as const) {
      const hook = mount(source);
      act(() => {
        const { editor } = hook.result.current;
        const result = send === 'apply' ? editor.apply(op) : editor.applyAll([op]);
        expect(result.ok).toBe(false);
      });
      expect(hook.result.current.editor.text).toBe(source);
      expect(hook.result.current.notice.editNotice).toBe(ALIASED);
    }
  });

  const fontSize = { path: `${ITEMS}[1]`, keys: ['style', 'fontSize'] } as const;
  const opsOf = (plan: FormatOpPlan): readonly Op[] => (plan.ok ? plan.ops : []);
  const usage = buildFormatUsage(USER) ?? { refs: new Map(), truncated: true };
  const budget = { textBytes: USER.length, maxBytes: 1_048_576 };

  it.each<[string, readonly Op[]]>([
    ['clearing a field', [{ op: 'removeKey', ...fontSize }]],
    ['setting a field', [{ op: 'setScalar', ...fontSize, value: 14 }]],
    ['deleting a format', opsOf(deleteFormatOps('stamp', usage))],
    ['renaming a format', opsOf(renameFormatOps('stamp', 'day', ['stamp'], usage, budget))],
  ])('names the alias when the edited item uses one and it refuses %s', (_what, ops) => {
    const hook = mount(USER);
    act(() => {
      const result = hook.result.current.editor.applyAll(ops);
      expect(result.ok).toBe(false);
    });
    expect(hook.result.current.editor.text).toBe(USER);
    expect(hook.result.current.notice.editNotice).toBe(ALIASED);
  });

  it('stays silent on a refusal that is not about an alias', () => {
    const hook = mount();
    const codes: OpError['code'][] = [];
    act(() => {
      hook.result.current.editor.subscribeRefused((error) => codes.push(error.code));
      hook.result.current.editor.apply({ op: 'removeItem', path: ITEMS, index: 9 });
      hook.result.current.editor.apply({ op: 'setScalar', keys: ['version'], value: Number.NaN });
      hook.result.current.editor.apply({
        op: 'setScalar',
        path: `${ITEMS}[1]`,
        keys: ['text', 'x'],
        value: 1,
      });
    });
    expect(codes).toEqual(['index_out_of_range', 'invalid_value', 'not_a_map']);
    expect(hook.result.current.notice.editNotice).toBeNull();
  });

  it('shows the newest reason, and none after the next committed edit', () => {
    const hook = mount();
    act(() => hook.result.current.notice.refuseCopy('too_many'));
    expect(hook.result.current.notice.editNotice).toBe('copy.notice.too_many');
    act(() => {
      hook.result.current.editor.apply({ op: 'removeItem', path: ITEMS, index: 0 });
    });
    expect(hook.result.current.notice.editNotice).toBe(ALIASED);
    act(() => {
      hook.result.current.editor.apply({ op: 'removeItem', path: ITEMS, index: 1 });
    });
    expect(hook.result.current.notice.editNotice).toBeNull();
  });
});

describe('Designer', () => {
  const PATHS = [`${ITEMS}[0]`, `${ITEMS}[1]`];

  async function drawShared() {
    const transport = makeTransport({ renderRaw: vi.fn(async () => outcomeStacked(PATHS)) });
    const { container } = draw(transport, { source: SHARED });
    await waitFor(() => expect(container.querySelectorAll('canvas')).toHaveLength(1));
  }

  it.each(['Delete', 'Group into a container'])(
    'says in the topbar why "%s" did nothing',
    async (row) => {
      await drawShared();
      fireEvent.contextMenu(screen.getByRole('button', { name: PATHS[0] }));
      fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: row }));
      expect(screen.getByText(SENTENCE)).toBeTruthy();
    },
  );

  it('says it above the document settings, where a format is deleted', async () => {
    await drawShared();
    pickMenu('File', 'Document settings');
    expect(screen.queryByText(SENTENCE)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Display formats/ }));
    fireEvent.click(screen.getByRole('button', { name: /stamp.*actions|actions.*stamp/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    expect(await screen.findByText(SENTENCE)).toBeTruthy();
  });

  const rows = (first: string, second: string) =>
    `sections:\n  body:\n    type: flow\n    items:\n      - ${first}\n      - ${second}\n`;
  function openItem(name: string) {
    pickMenu('File', 'Edit data fields…');
    const row = within(screen.getByRole('navigation'))
      .getAllByRole('button')
      .find((button) => (button.textContent ?? '').startsWith(name));
    fireEvent.click(row as HTMLElement);
  }
  const TOTAL = 'type: object\nproperties:\n  total: { type: string }\n';

  it.each([
    [
      'the template',
      rows('{ type: text, data: &d { key: total } }', '{ type: text, data: *d }'),
      TOTAL,
    ],
    [
      'the definitions',
      rows('{ type: text, data: { key: total } }', '{ type: rect }'),
      `$defs: &p { total: { type: string } }\ntype: object\nproperties: *p\n`,
    ],
  ])(
    'says it above the data items when a rename meets an alias in %s',
    async (_w, source, defs) => {
      const onChange = vi.fn();
      draw(makeTransport(), { source, definitions: defs, onChange });
      openItem('total');
      fireEvent.click(screen.getByRole('button', { name: 'Change data name' }));
      const form = screen.getByRole('form', { name: 'Change data name' });
      // An unchanged name is no refusal to report: the button is simply off.
      expect(within(form).queryByRole('status')).toBeNull();
      fireEvent.change(within(form).getByLabelText('New data name'), {
        target: { value: 'grand' },
      });
      expect(screen.queryByText(SENTENCE)).toBeNull();
      fireEvent.submit(form);
      expect(await screen.findByText(SENTENCE)).toBeTruthy();
      expect(within(form).queryByRole('status')).toBeNull();
      expect(onChange).not.toHaveBeenCalledWith(expect.stringContaining('grand'));
    },
  );

  it.each([
    [
      'the map that holds it is an alias',
      '$defs: &p { total: { type: number }, n: { type: string } }\ntype: object\nproperties: *p\n',
    ],
    [
      'another item is its alias',
      'type: object\nproperties: { total: &t { type: number }, other: *t, n: { type: string } }\n',
    ],
  ])('says it above the data items when a delete is refused: %s', async (_w, definitions) => {
    const onParamsChange = vi.fn();
    const onDefinitionsChange = vi.fn();
    const source = rows('{ type: text, text: a }', '{ type: rect }');
    const params = '{"total": 1234, "n": "a"}';
    draw(makeTransport(), { source, definitions, params, onParamsChange, onDefinitionsChange });
    openItem('total');
    onParamsChange.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText(SENTENCE)).toBeTruthy();
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(onDefinitionsChange).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('1234')).toBeTruthy();
  });

  function editLabel(value: string) {
    openItem('total');
    const label = screen.getByLabelText('Display label');
    fireEvent.change(label, { target: { value } });
    fireEvent.blur(label);
  }
  const PLAIN = rows('{ type: text, text: a }', '{ type: rect }');
  const FULL = /limit is reached/;

  it('says it above the data items when a label is refused, and not that the edit list is full', async () => {
    const onDefinitionsChange = vi.fn();
    const definitions =
      '$defs: &p { total: { type: number } }\ntype: object\nproperties: *p\nrequired: [total]\n';
    draw(makeTransport(), { source: PLAIN, definitions, onDefinitionsChange });
    editLabel('Grand total');
    expect(await screen.findByText(SENTENCE)).toBeTruthy();
    expect(screen.queryByText(FULL)).toBeNull();
    expect(onDefinitionsChange).not.toHaveBeenCalled();
  });

  it('says that the edit list is full in the rail alone, and nothing for a label that changed', () => {
    // All on one data item: the panel draws a row for each item.
    const initialDefinitionsEdits = Array.from(
      { length: MAX_DEFS_EDITS - 1 },
      (_, i): Op => ({ op: 'setScalar', keys: ['properties', 'f', 'title'], value: `x${i}` }),
    );
    const onDefinitionsChange = vi.fn();
    draw(makeTransport(), {
      source: PLAIN,
      definitions: TOTAL,
      initialDefinitionsEdits,
      onDefinitionsChange,
    });
    editLabel('Grand total');
    expect(onDefinitionsChange).toHaveBeenLastCalledWith(
      expect.stringContaining('Grand total'),
      expect.anything(),
    );
    expect(screen.queryByText(SENTENCE)).toBeNull();
    expect(screen.queryByText(FULL)).toBeNull();
    const about = screen.getByLabelText('Description');
    fireEvent.change(about, { target: { value: 'one too many' } });
    fireEvent.blur(about);
    expect(screen.getByText(FULL)).toBeTruthy();
    expect(screen.queryByText(SENTENCE)).toBeNull();
  });
});
