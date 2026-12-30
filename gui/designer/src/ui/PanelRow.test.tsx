// The row of a panel: how the label is tied to one input and to a group of
// controls, and where a wide control goes. jsdom lays nothing out, so the
// placement cases read the grid columns off the row's class; the widths
// themselves are looked at on the gallery page.

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PanelRow, type PanelRowIds } from './PanelRow';

/** Where a child of a row says it goes in the row's grid. */
function placement(child: Element): string[] {
  return Array.from(child.classList).filter((name) => /^(col|row)-(start|span)-/.test(name));
}

describe('PanelRow', () => {
  it('names one input with the label', () => {
    render(
      <PanelRow label="Font size" kind="input">
        {({ controlId }) => <input id={controlId} type="text" />}
      </PanelRow>,
    );
    const input = screen.getByLabelText('Font size');
    expect(input).toBe(screen.getByRole('textbox', { name: 'Font size' }));
    expect(screen.getByText('Font size').tagName).toBe('LABEL');
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('passes a click on the label to a checkbox in the right column', () => {
    render(
      <PanelRow label="Page break" kind="input">
        {({ controlId }) => <input id={controlId} type="checkbox" />}
      </PanelRow>,
    );
    fireEvent.click(screen.getByText('Page break'));
    expect((screen.getByRole('checkbox', { name: 'Page break' }) as HTMLInputElement).checked).toBe(
      true,
    );
  });

  it('names a group of controls with the label, without a <label> element', () => {
    render(
      <PanelRow label="Lines" kind="group">
        {() => <button type="button">Underline</button>}
      </PanelRow>,
    );
    const group = screen.getByRole('group', { name: 'Lines' });
    expect(group.contains(screen.getByRole('button', { name: 'Underline' }))).toBe(true);
    expect(screen.getByText('Lines').tagName).toBe('SPAN');
  });

  it('gives the control the ids of the row, and no description', () => {
    const seen: PanelRowIds[] = [];
    const collect = (ids: PanelRowIds) => {
      seen.push(ids);
      return <input id={ids.controlId} />;
    };
    render(
      <>
        <PanelRow label="Width" kind="input">
          {collect}
        </PanelRow>
        <PanelRow label="Height" kind="input">
          {collect}
        </PanelRow>
      </>,
    );
    expect(seen.map((ids) => ids.describedBy)).toEqual([undefined, undefined]);
    expect(seen.map((ids) => document.getElementById(ids.labelId)?.textContent)).toEqual([
      'Width',
      'Height',
    ]);
    expect(new Set(seen.flatMap((ids) => [ids.controlId, ids.labelId])).size).toBe(4);
  });

  it('puts the help after the words of the label, and names nothing with it', () => {
    const help = <button type="button">About it</button>;
    const { container } = render(
      <>
        <PanelRow label="Font size" kind="input" help={help}>
          {({ controlId }) => <input id={controlId} type="text" />}
        </PanelRow>
        <PanelRow label="Lines" kind="group" help={help} note={<p>From the style</p>}>
          {() => <button type="button">Underline</button>}
        </PanelRow>
      </>,
    );
    expect(screen.getByRole('textbox', { name: 'Font size' })).toBeTruthy();
    const group = screen.getByRole('group', { name: 'Lines' });
    expect(group.textContent).toBe('Underline');
    const cells = Array.from(container.children, (row) => row.children[0]);
    expect(cells.map((cell) => cell.textContent)).toEqual(['Font size About it', 'Lines About it']);
    // The cell is laid out as a label alone is.
    expect(cells.map((cell) => cell.className)).toEqual([
      'block min-w-0 break-words text-sm text-muted',
      'block min-w-0 break-words text-sm text-muted row-span-2',
    ]);
    expect(cells.map((cell) => cell.children[0].className)).toEqual(['', '']);
  });

  it('puts a button for the row after its control, outside the group', () => {
    for (const wide of [false, true]) {
      const { container, unmount } = render(
        <PanelRow
          label="Lines"
          kind="group"
          wide={wide}
          action={<button type="button">Clear</button>}
        >
          {() => <button type="button">Underline</button>}
        </PanelRow>,
      );
      expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
        'Underline',
        'Clear',
      ]);
      const group = screen.getByRole('group', { name: 'Lines' });
      expect(group.contains(screen.getByRole('button', { name: 'Clear' }))).toBe(false);
      const row = container.firstElementChild as HTMLElement;
      expect(row.children).toHaveLength(3);
      // Below its label, the control takes the second line, and the button the
      // end of the first.
      expect(Array.from(row.children, (child) => placement(child))).toEqual(
        wide
          ? [[], ['col-span-full', 'row-start-2'], ['col-start-2', 'row-start-1']]
          : [[], [], []],
      );
      unmount();
    }
  });

  it('describes the control of an input row with the note, and a group row as a group', () => {
    for (const wide of [false, true]) {
      const { unmount } = render(
        <>
          <PanelRow label="Font size" kind="input" wide={wide} note={<p>From the style</p>}>
            {({ controlId, describedBy }) => (
              <input id={controlId} aria-describedby={describedBy} type="text" />
            )}
          </PanelRow>
          <PanelRow label="Lines" kind="group" wide={wide} note={<p>From the parent</p>}>
            {() => <button type="button">Underline</button>}
          </PanelRow>
        </>,
      );
      expect(
        screen.getByRole('textbox', { name: 'Font size', description: 'From the style' }),
      ).toBeTruthy();
      expect(
        screen.getByRole('group', { name: 'Lines', description: 'From the parent' }),
      ).toBeTruthy();
      unmount();
    }
  });

  it('puts the note under the control, last in the row', () => {
    const row = (wide: boolean, action: boolean) => {
      const { container, unmount } = render(
        <PanelRow
          label="Lines"
          kind="group"
          wide={wide}
          action={action ? <button type="button">Clear</button> : undefined}
          note={<button type="button">From the style</button>}
        >
          {() => <button type="button">Underline</button>}
        </PanelRow>,
      );
      const element = container.firstElementChild as HTMLElement;
      const drawn = Array.from(element.children, (child) => [
        child.textContent,
        ...placement(child),
      ]);
      unmount();
      return drawn;
    };
    // The label takes both lines, so one that wraps does not push the note down.
    expect(row(false, true)).toEqual([
      ['Lines', 'row-span-2'],
      ['Underline'],
      ['Clear'],
      ['From the style', 'col-start-2', 'row-start-2'],
    ]);
    expect(row(false, false)).toEqual([
      ['Lines', 'row-span-2'],
      ['Underline'],
      ['From the style', 'col-start-2', 'row-start-2'],
    ]);
    expect(row(true, true)).toEqual([
      ['Lines'],
      ['Underline', 'col-span-full', 'row-start-2'],
      ['Clear', 'col-start-2', 'row-start-1'],
      ['From the style', 'col-span-full', 'row-start-3'],
    ]);
  });

  it('puts the control beside the label, and a wide one below it', () => {
    const row = (wide?: boolean) => {
      const { container, unmount } = render(
        <PanelRow label="Data key" kind="input" wide={wide}>
          {({ controlId }) => <input id={controlId} />}
        </PanelRow>,
      );
      const element = container.firstElementChild as HTMLElement;
      const drawn = {
        columns: /grid-cols-\[(\S+)\]/.exec(element.className)?.[1],
        margin: element.classList.contains('mb-2'),
        label: element.children[0].className,
        order: Array.from(element.children, (child) => child.querySelector('input') !== null),
        control: element.children[1].className,
      };
      unmount();
      return drawn;
    };
    // `break-words` wraps a key name, which has no spaces.
    const label = 'block min-w-0 break-words text-sm text-muted';
    const order = [false, true];
    const beside = {
      columns: '5.5rem_minmax(0,12.5rem)_1.25rem',
      margin: true,
      label,
      order,
      control: 'min-w-0',
    };
    expect(row()).toEqual(beside);
    expect(row(false)).toEqual(beside);
    // The first two columns are as wide as the label and control beside it, so the
    // buttons of all rows line up.
    expect(row(true)).toEqual({
      columns: 'minmax(0,18.75rem)_1.25rem_minmax(0,1fr)',
      margin: true,
      label: 'mb-0.5 block text-sm text-muted min-w-0 break-words pr-1.5',
      order,
      control: 'col-span-full row-start-2 min-w-0',
    });
  });
});
