// When a style's row says that the heading reads another value than it shows.

import { describe, expect, it } from 'vitest';
import type { PartCascade } from '../../toolbar/effective';
import { helpFor } from './styleWords';

const t = (key: string, args?: Record<string, unknown>) =>
  args === undefined ? key : `${key}:${String(args.value)}`;

const part = (
  name: string,
  cascade: string,
  cascadeOrigin: PartCascade['cascadeOrigin'] = cascade === '' ? 'unset' : 'row',
): PartCascade => ({ part: name, cascade, cascadeOrigin, cascadeStyleName: '' });

const help = (parts: readonly PartCascade[], own = '', initial = 'left') =>
  helpFor(t, 'textAlign', own, parts, initial);

describe('helpFor', () => {
  it('names the heading’s value where it is another', () => {
    expect(help([part('body', 'right'), part('label', 'center')])).toBe(
      'panel.column.labelValue:style.value.textAlign.center',
    );
  });

  it('compares with what the engine starts at where one has no value', () => {
    expect(help([part('body', 'right'), part('label', '')])).toBe(
      'panel.column.labelValue:style.value.textAlign.left',
    );
    expect(help([part('body', ''), part('label', 'left')])).toBeUndefined();
    expect(help([part('body', 'right'), part('label', '')], '', '')).toBeUndefined();
  });

  it('says nothing over the place’s own value, which reaches both', () => {
    expect(help([part('body', 'right'), part('label', 'center')], 'right')).toBeUndefined();
  });

  it('says nothing where the two are the same, or there is one', () => {
    expect(help([part('body', 'center'), part('label', 'center')])).toBeUndefined();
    expect(help([part('label', 'center')])).toBeUndefined();
    expect(help([part('body', 'right'), part('other', 'center')])).toBeUndefined();
  });

  it('says nothing where one of the two cannot be told', () => {
    expect(help([part('body', 'right'), part('label', '', 'unknown')])).toBeUndefined();
    expect(help([part('body', '', 'unknown'), part('label', 'right')])).toBeUndefined();
  });
});
