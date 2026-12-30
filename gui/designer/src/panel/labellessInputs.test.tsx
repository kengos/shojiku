// The panel's inputs without a label: what each draws around its value in
// each state (the room for a unit badge, the muted tag, the hover target of a
// hint), the element that describes it, the line under a data key, and the colour
// popover's words. jsdom reads
// no CSS, so the states are read off the class names.

import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n/context';
import { SelectInput } from './choiceFields';
import { FieldPickerInput } from './FieldPicker';
import { FormatPickerInput } from './FormatPicker';
import { TextInput } from './fields';
import { ColorValue } from './PanelColorRow';
import type { PickerOption } from './pickerModel';
import { StepperInput, type StepperInputProps } from './StepperInput';
import { CheckInput } from './schema/scalarControls';

function draw(input: ReactNode) {
  return render(<I18nProvider locale="en">{input}</I18nProvider>);
}

const words = (element: Element | null) =>
  (element?.className ?? '').split(' ').filter((word) => word !== '');

const BOX = 'w-full rounded-md border border-border bg-surface px-2 py-1 text-text';

it('describes each input with the element it is handed', () => {
  const at = { id: 'x', describedBy: 'note', onCommit: vi.fn() };
  const inputs: readonly ReactNode[] = [
    <StepperInput key="stepper" {...at} label="X" value="" canStep onStep={vi.fn()} />,
    <TextInput key="text" {...at} value="" />,
    <SelectInput key="select" {...at} value="" options={[]} noneLabel="None" />,
    <FieldPickerInput key="field" {...at} value="" options={[]} />,
    <FormatPickerInput key="format" {...at} value="" options={[]} />,
    <CheckInput key="check" id="x" describedBy="note" checked onToggle={vi.fn()} />,
  ];
  for (const input of inputs) {
    const { container, unmount } = draw(input);
    expect(container.querySelector('#x')?.getAttribute('aria-describedby')).toBe('note');
    unmount();
  }
});

describe('StepperInput', () => {
  function classes(props: Partial<StepperInputProps>) {
    const { unmount } = draw(
      <StepperInput
        id="x"
        label="X"
        value="12"
        canStep
        onCommit={vi.fn()}
        onStep={vi.fn()}
        {...props}
      />,
    );
    const input = screen.getByRole('textbox');
    const drawn = {
      input: words(input),
      field: words(input.parentElement),
      buttons: words(screen.getByRole('button', { name: 'Increase X' }).parentElement),
    };
    unmount();
    return drawn;
  }
  const INPUT_WORDS = `${BOX} w-full min-w-0 rounded-r-none`.split(' ');
  const FIELD_WORDS = ['relative', 'flex', 'min-w-0', 'flex-1'];
  const BUTTONS_WORDS = ['-ml-px', 'flex', 'shrink-0', 'flex-col'];

  it('draws a plain number with no extra room', () => {
    expect(classes({})).toEqual({
      input: INPUT_WORDS,
      field: FIELD_WORDS,
      buttons: BUTTONS_WORDS,
    });
  });

  it('keeps room for the unit badge, and is the hover target of a unit hint', () => {
    expect(classes({ unit: 'pt' }).input).toEqual([...INPUT_WORDS, 'pr-11']);
    expect(classes({ unit: 'pt' }).field).toEqual(FIELD_WORDS);
    expect(classes({ unit: 'pt', unitHint: 'mm, cm' }).field).toEqual([
      ...FIELD_WORDS,
      'group/tip',
    ]);
  });

  it('mutes a value that carries a tag', () => {
    expect(classes({ tag: 'auto' }).input).toEqual([...INPUT_WORDS, 'pr-11', 'text-muted']);
  });

  it('makes the ▲▼ column a hover target only where the reason is given for a stopped step', () => {
    const tip = [...BUTTONS_WORDS, 'group/tip', 'relative'];
    expect(classes({ canStep: false, stepHint: 'why' }).buttons).toEqual(tip);
    expect(classes({ canStep: false }).buttons).toEqual(BUTTONS_WORDS);
    expect(classes({ canStep: true, stepHint: 'why' }).buttons).toEqual(BUTTONS_WORDS);
  });

  it('stops one button alone, and then gives no reason', () => {
    const drawn = classes({ canStep: (dir) => dir === 1, stepHint: 'why' });
    expect(drawn.buttons).toEqual(BUTTONS_WORDS);
    draw(
      <StepperInput
        id="x"
        label="X"
        value="1"
        canStep={(dir) => dir === -1}
        onCommit={vi.fn()}
        onStep={vi.fn()}
      />,
    );
    const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
    expect(button('Increase X').disabled).toBe(true);
    expect(button('Decrease X').disabled).toBe(false);
  });

  it('dims a stopped button and rounds only the outer corners', () => {
    draw(
      <StepperInput
        id="x"
        label="X"
        value=""
        canStep={false}
        onCommit={vi.fn()}
        onStep={vi.fn()}
      />,
    );
    const up = words(screen.getByRole('button', { name: 'Increase X' }));
    const down = words(screen.getByRole('button', { name: 'Decrease X' }));
    expect(up).toContain('disabled:opacity-40');
    expect(up.filter((word) => word.startsWith('rounded'))).toEqual(['rounded-tr-md']);
    expect(down).toContain('disabled:opacity-40');
    expect(down.filter((word) => word.startsWith('rounded'))).toEqual(['rounded-br-md']);
  });
});

describe('TextInput', () => {
  function classes(props: { unit?: string; unitHint?: string }) {
    const { unmount } = draw(<TextInput id="x" value="12" onCommit={vi.fn()} {...props} />);
    const input = screen.getByRole('textbox');
    const drawn = { input: words(input), field: words(input.parentElement) };
    unmount();
    return drawn;
  }

  it('keeps room for the unit badge, and is the hover target of a unit hint', () => {
    const input = `${BOX} w-full min-w-0`.split(' ');
    const field = ['relative', 'flex', 'min-w-0'];
    expect(classes({})).toEqual({ input, field });
    expect(classes({ unit: 'pt' })).toEqual({ input: [...input, 'pr-9'], field });
    expect(classes({ unit: 'pt', unitHint: 'mm, cm' })).toEqual({
      input: [...input, 'pr-9'],
      field: [...field, 'group/tip'],
    });
  });

  it('puts the value back after a commit that did not change it', () => {
    draw(<TextInput id="x" value="12" onCommit={vi.fn()} />);
    fireEvent.blur(screen.getByRole('textbox'), { target: { value: 'abc' } });
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('12');
  });

  it('keeps the same input through a blur that leaves the text as it was', () => {
    draw(<TextInput id="x" value="12" onCommit={vi.fn()} />);
    const node = screen.getByRole('textbox');
    fireEvent.blur(node);
    expect(screen.getByRole('textbox')).toBe(node);
  });
});

describe('FieldPickerInput', () => {
  const OPTIONS: readonly PickerOption[] = [
    { key: 'name', label: 'Name', type: 'string', sample: 'Aoi', enumValues: [] },
  ];

  it('describes a key it offers below the input, and draws no line for another key', () => {
    const lines = (value: string) => {
      const { container, unmount } = draw(
        <FieldPickerInput id="x" value={value} options={OPTIONS} onCommit={vi.fn()} />,
      );
      const texts = Array.from(container.querySelectorAll('p'), (line) => line.textContent);
      unmount();
      return texts;
    };
    expect(lines('name')).toEqual(['Name·Text·Aoi']);
    expect(lines('other')).toEqual([]);
  });
});

describe('ColorValue', () => {
  it('names the swatch, and words the custom and clear rows of its popover', () => {
    draw(<ColorValue label="Color" value="#000000" onCommit={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Color' }));
    expect(screen.getByLabelText('Custom')).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Clear' })).toBeTruthy();
  });
});
