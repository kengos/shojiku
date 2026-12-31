// Which style keys get a row, and whether it is a field, for the places a style
// is written: what the place takes, what the engine has, what the document
// holds, the direction of the text, and the keys another part edits.

import { describe, expect, it } from 'vitest';
import { known } from '../../testkit/styleKeyNames';
import { type StyleFieldsInput, styleFields } from './styleFields';

const BORDER = ['borderWidth', 'borderStyle', 'borderColor'];

function fieldsOf(input: Partial<StyleFieldsInput> & Pick<StyleFieldsInput, 'surface'>) {
  return styleFields({
    own: {},
    capabilities: undefined,
    vertical: undefined,
    special: [],
    ...input,
  });
}

/** The keys that get a field, and the ones that get their value and × only. */
function split(input: Parameters<typeof fieldsOf>[0]) {
  const fields = fieldsOf(input);
  const keys = (editable: boolean) =>
    fields.filter((field) => field.editable === editable).map((field) => field.key);
  return { fields: known(keys(true)), without: keys(false) };
}

const rect = { kind: 'itemStyle', type: 'rect' } as const;
const text = { kind: 'itemStyle', type: 'text' } as const;

describe('styleFields', () => {
  it('lists what the place takes, less what another part edits', () => {
    expect(split({ surface: rect, special: BORDER })).toEqual({
      fields: ['backgroundColor', 'borderRadius', 'opacity'],
      without: [],
    });
  });

  it('lists a key the text direction rules out only when it is in the document', () => {
    const listed = (input: Partial<StyleFieldsInput>) =>
      split({ surface: text, ...input }).fields.includes('textOrientation');
    expect(listed({ vertical: false })).toBe(false);
    expect(listed({ vertical: true })).toBe(true);
    expect(listed({ vertical: undefined })).toBe(true);
    expect(listed({ vertical: false, own: { textOrientation: 'upright' } })).toBe(true);
  });

  it('never lists a key another part edits, set or not', () => {
    const { fields, without } = split({
      surface: { kind: 'itemStyle', type: 'char_grid' },
      own: { borderWidth: 1, borderColor: '#112233', borderStyle: 'dashed' },
      special: ['borderWidth', 'borderColor'],
    });
    expect(fields).toContain('backgroundColor');
    expect(fields.filter((key) => key.startsWith('border'))).toEqual([]);
    expect(without).toEqual(['borderStyle']);
  });

  it('lists a key the place does not take only for its value', () => {
    const table = { kind: 'itemStyle', type: 'table' } as const;
    expect(split({ surface: table }).without).toEqual([]);
    expect(
      split({ surface: table, own: { borderRadius: 4, backgroundColor: '#112233' } }).without,
    ).toEqual(['backgroundColor', 'borderRadius']);
    expect(
      split({ surface: { kind: 'columnStyle', content: 'qr_code' }, own: { fontSize: 12 } })
        .without,
    ).toEqual(['fontSize']);
  });

  it('lists no key of a `Style` in the style of a line, which is a shape of its own', () => {
    const listed = split({ surface: { kind: 'lineStyle' }, own: { width: 2, borderWidth: 1 } });
    expect(listed.fields).toContain('opacity');
    expect(listed.without).toEqual([]);
  });

  it('lists a key the engine lacks only for its value', () => {
    const capabilities = ['style.opacity', 'style.borderRadius'];
    expect(split({ surface: rect, capabilities })).toEqual({
      fields: ['borderRadius', 'opacity'],
      without: [],
    });
    expect(split({ surface: rect, capabilities, own: { borderWidth: 1 } }).without).toEqual([
      'borderWidth',
    ]);
    // An image needs a capability of its own for its opacity.
    const image = { kind: 'itemStyle', type: 'image' } as const;
    expect(split({ surface: image, capabilities, own: { opacity: 0.5 } })).toEqual({
      fields: ['borderRadius'],
      without: ['opacity'],
    });
  });

  it('takes a `~` for an unset key, and leaves out one the schema does not have', () => {
    expect(split({ surface: rect, own: { fontSize: null, sparkle: 1 } }).without).toEqual([]);
  });
});
