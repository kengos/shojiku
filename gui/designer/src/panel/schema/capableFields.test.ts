// Which fields the engine can read, against the committed catalog: a gated key goes
// with its capability, and an ungated host keeps all.

import { surfaceFields } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { capableFields } from './capableFields';
import { COMPOSITES } from './composites';

describe('capableFields', () => {
  const fields = surfaceFields({ kind: 'style' }, COMPOSITES);
  const keys = (of: typeof fields) => of.map((field) => field.key).sort();

  it('keeps every field for a host that gates nothing', () => {
    expect(capableFields(fields, undefined)).toEqual(fields);
  });

  it('drops a field whose capability the host lacks, keeps one it reports', () => {
    const ungated = ['color', 'fontFamily', 'fontSize', 'lineHeight', 'textAlign'];
    expect(keys(capableFields(fields, []))).toEqual(ungated);
    expect(keys(capableFields(fields, ['style.lineBreak', 'style.border']))).toEqual(
      [...ungated, 'borderColor', 'borderWidth', 'lineBreak'].sort(),
    );
  });
});
