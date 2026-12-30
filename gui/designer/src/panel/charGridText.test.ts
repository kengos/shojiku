import { describe, expect, it } from 'vitest';
import { charGridVertical } from './charGridText';
import { verticalOptionLabel } from './styleLabels';

describe('a char_grid’s direction', () => {
  it('reads the direction from the item’s own writingMode field', () => {
    expect(charGridVertical(() => ({ writingMode: 'vertical_rl' }), 'p')).toBe(true);
    expect(charGridVertical(() => ({ style: { writingMode: 'vertical_rl' } }), 'p')).toBe(false);
  });
});

describe('a vertical line’s option names', () => {
  const t = (key: string) => key;
  it('names textAlign by the line’s start and end, and every other field as usual', () => {
    expect(verticalOptionLabel(t, 'textAlign', 'left')).toBe('style.value.textAlign.vertical.left');
    expect(verticalOptionLabel(t, 'textAlign', 'right')).toBe(
      'style.value.textAlign.vertical.right',
    );
    expect(verticalOptionLabel(t, 'textAlign', 'justify')).toBe('justify');
    expect(verticalOptionLabel(t, 'fontWeight', 'bold')).toBe('style.value.fontWeight.bold');
  });
});
