import { describe, expect, it } from 'vitest';
import { charGridCombineHint, charGridVertical } from './charGridText';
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

describe('a char_grid’s tate-chu-yoko hint', () => {
  const inherited = {
    value: 'all',
    cascade: 'all',
    own: '',
    origin: 'inherited',
    styleName: '',
    cascadeOrigin: 'inherited',
    cascadeStyleName: '',
  } as const;
  it('drops an inherited `all`, which the grid combines nothing for', () => {
    expect(charGridCombineHint(inherited)).toEqual({
      value: '',
      cascade: '',
      own: '',
      origin: 'unset',
      styleName: '',
      cascadeOrigin: 'unset',
      cascadeStyleName: '',
    });
  });
  it('keeps a digit run, and the grid’s own value', () => {
    const digits = { ...inherited, value: 'digits2', cascade: 'digits2' };
    expect(charGridCombineHint(digits)).toBe(digits);
    const own = { ...digits, own: 'all', origin: 'own' } as const;
    expect(charGridCombineHint(own)).toBe(own);
  });
  it('gives way to nothing where the grid’s own value hides an inherited `all`', () => {
    const own = { ...inherited, value: 'digits2', own: 'digits2', origin: 'own' } as const;
    expect(charGridCombineHint(own)).toEqual({
      value: 'digits2',
      cascade: '',
      own: 'digits2',
      origin: 'own',
      styleName: '',
      cascadeOrigin: 'unset',
      cascadeStyleName: '',
    });
  });
});
