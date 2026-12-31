// @vitest-environment node
// How far one −/+ or ▲▼ click of the toolbar and the border menu moves a value:
// what the panel's table of steps says of that key. The table is replaced here,
// since every step it has for these keys today is 1.

import { expect, it, vi } from 'vitest';
import { radiusStepOps, readRadius } from '../panel/borderRadius';
import { fontSizeStepOp } from './model';

vi.mock('../panel/schema/steps', () => ({
  stepOf: (shape: string, key: string) =>
    new Map([
      ['Style.fontSize', 2],
      ['Style.borderRadius', 4],
    ]).get(`${shape}.${key}`) ?? 1,
}));

it('moves the size by its step', () => {
  const size = { value: '12', cascade: '', own: '12', origin: 'own' } as const;
  const effective = {
    ...size,
    cascadeOrigin: 'unset',
    styleName: '',
    cascadeStyleName: '',
  } as const;
  expect(fontSizeStepOp('p', effective, 1)).toMatchObject({ value: 14 });
  expect(fontSizeStepOp('p', effective, -1)).toMatchObject({ value: 10 });
});

it('moves the corner radius by its step', () => {
  const radius = readRadius(() => ({ style: { borderRadius: 12 } }), 'p');
  expect(radiusStepOps('p', radius, 1)).toMatchObject([{ value: 16 }]);
  expect(radiusStepOps('p', radius, -1)).toMatchObject([{ value: 8 }]);
});
