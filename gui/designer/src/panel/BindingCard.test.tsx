// One declaration's card on its own, for what the list's section cannot reach:
// a field list whose only row goes away with its value.

import type { CatalogField } from '@shojiku/designer-core';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../i18n/context';
import { BindingCard } from './BindingCard';

/** A key with no control: its row goes away with its value. */
const MAP: CatalogField = {
  key: 'bindings',
  spec: { kind: 'map', entry: [] },
  needs: [],
  condition: undefined,
  inert: [],
  below: [],
  required: false,
  initial: undefined,
};

/** The card over a declaration that an edit empties. */
function Host() {
  const [values, setValues] = useState<Record<string, unknown>>({ bindings: { a: 'b' } });
  return (
    <I18nProvider locale="en">
      <ul>
        <BindingCard
          path="sections.body.items.0"
          declaration={{ name: 'total', key: '', values }}
          uses={1}
          fields={[MAP]}
          context={{ unset: 'blank', refs: {} }}
          onApply={() => setValues({})}
          onDelete={() => {}}
        />
      </ul>
    </I18nProvider>
  );
}

describe('BindingCard', () => {
  it('moves the focus to Delete when the last row goes away with its value', () => {
    render(<Host />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear Merge fields' }));
    expect(screen.queryByRole('group', { name: 'Merge fields' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Delete' }));
  });
});
