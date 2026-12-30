import { describe, expect, it } from 'vitest';
import { spanMetricOp } from './typographyOps';

const SPAN = 'sections.body.items[0].spans[0]';

describe('typographyOps: what a text fragment field writes', () => {
  it('writes a size as a length: a bare numeral is a number', () => {
    expect(spanMetricOp(SPAN, { key: 'fontSize', kind: 'length' }, '', '12')).toEqual({
      op: 'setScalar',
      path: SPAN,
      keys: ['style', 'fontSize'],
      value: 12,
    });
  });

  it('refuses a size the engine cannot read or would not draw', () => {
    for (const raw of ['abc', '0', '-1', '0em', '1001']) {
      expect(spanMetricOp(SPAN, { key: 'fontSize', kind: 'length' }, '12', raw), raw).toBeNull();
    }
  });

  it('writes a family as the text typed, a numeral included', () => {
    expect(spanMetricOp(SPAN, { key: 'fontFamily', kind: 'text' }, '', '12')).toEqual({
      op: 'setScalar',
      path: SPAN,
      keys: ['style', 'fontFamily'],
      value: '12',
    });
  });

  it('writes nothing for the value the field already shows', () => {
    expect(spanMetricOp(SPAN, { key: 'fontSize', kind: 'length' }, '12', '12')).toBeNull();
  });
});
