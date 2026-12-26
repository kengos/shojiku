// The panel row examples: one panel per width with every row in it, each
// control named by its label, and an edit that is not kept.

import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../i18n/context';
import { PanelRowGallery } from './PanelRowGallery';

function renderRows() {
  render(
    <I18nProvider locale="en">
      <PanelRowGallery />
    </I18nProvider>,
  );
  return screen.getAllByRole('figure');
}

describe('PanelRowGallery', () => {
  it('draws the rows once per width a panel gives them', () => {
    const panels = renderRows();
    expect(
      panels.map((panel) => [
        panel.querySelector('figcaption')?.textContent,
        (panel.querySelector('figcaption + div') as HTMLElement).style.width,
      ]),
    ).toEqual([
      ['Property panel (255px)', '255px'],
      ['Card in the property panel (237px)', '237px'],
      ['Dialog (410px)', '410px'],
    ]);
  });

  it('names each control with the label of its row', () => {
    const panel = within(renderRows()[0]);
    const value = (label: string) => (panel.getByLabelText(label) as HTMLInputElement).value;
    expect({
      stepper: value('Font size'),
      select: value('Weight'),
      wrapped: value("Last line when rows don't fit"),
      keyName: value('textCombineUprightDigits'),
      dataKey: value('Data key'),
      format: value('Format'),
    }).toEqual({
      stepper: '10',
      select: 'bold',
      wrapped: '+{count}',
      keyName: '2',
      dataKey: 'customer.name',
      format: '#,##0',
    });
    expect((panel.getByLabelText('autoPageBreak') as HTMLInputElement).checked).toBe(true);
    const lines = within(panel.getByRole('group', { name: 'Underline & strikethrough' }));
    expect(lines.getAllByRole('checkbox').map((box) => (box as HTMLInputElement).checked)).toEqual([
      true,
      false,
    ]);
    expect(
      within(panel.getByRole('group', { name: 'Background' })).getByText('#b91c1c'),
    ).toBeTruthy();
  });

  it('words the choices of the select and describes the data key', () => {
    const panel = within(renderRows()[0]);
    const options = within(panel.getByLabelText('Weight')).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual(['(default)', 'Regular', 'Bold']);
    expect(panel.getByText('Customer name').closest('p')?.textContent).toBe(
      'Customer name·Text·Shojiku Inc.',
    );
  });

  it('leaves an example as it was after an edit', () => {
    const panel = within(renderRows()[0]);
    const box = panel.getByLabelText('autoPageBreak') as HTMLInputElement;
    fireEvent.click(box);
    expect(box.checked).toBe(true);
  });

  it('draws the clear button on some of the rows', () => {
    const panel = within(renderRows()[0]);
    expect(
      panel.getAllByRole('button', { name: /^Clear / }).map((b) => b.getAttribute('aria-label')),
    ).toEqual([
      'Clear Font size',
      "Clear Last line when rows don't fit",
      'Clear Underline & strikethrough',
      'Clear Background',
      'Clear Format',
    ]);
  });

  it('names the step buttons after the row', () => {
    const panel = within(renderRows()[0]);
    expect(panel.getByRole('button', { name: 'Increase Font size' })).toBeTruthy();
  });
});
