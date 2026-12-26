// Tests for BorderPen.tsx on its own: a width the ▲▼ step cannot move. The
// editor around it clamps a typed width to the engine's maximum, so only a pen
// handed in directly can hold one.

import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../i18n/context';
import { BorderPen } from './BorderPen';
import type { Pen } from './borderTypes';

function Harness({ width }: { readonly width: number }) {
  const [pen, setPen] = useState<Pen>({ width, color: '#000000', style: 'solid' });
  return (
    <I18nProvider locale="en">
      <BorderPen pen={pen} setPen={setPen} />
    </I18nProvider>
  );
}

describe('BorderPen', () => {
  it('leaves a width the step cannot move as it is', () => {
    render(<Harness width={1e17} />);
    const input = () => screen.getByLabelText('Line width') as HTMLInputElement;
    fireEvent.click(screen.getByRole('button', { name: 'Increase Line width' }));
    expect(input().value).toBe('100000000000000000');
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Line width' }));
    expect(input().value).toBe('100000000000000000');
  });
});
