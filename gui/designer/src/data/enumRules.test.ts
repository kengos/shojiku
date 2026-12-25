// The engine mirrors behind the choices notices: the `(type, format)` field-type
// table, the labels-ignored predicate (unknown formats keep labels; the labeled
// FORM counts even with an empty label) and the type-mismatch flag — each
// asked of the real engine in `integration/definitionsMirrors.test.ts`.

import { describe, expect, it } from 'vitest';
import type { EnumRow } from './enumModel';
import { engineFieldType, labelsIgnored, memberMismatch } from './enumRules';

const LABELED: EnumRow[] = [{ value: 'a', label: 'A', labeled: true }];
const EMPTY_LABEL: EnumRow[] = [{ value: 'a', label: '', labeled: true }];
const BARE: EnumRow[] = [{ value: 'a', label: '', labeled: false }];

describe('engineFieldType', () => {
  it.each([
    ['string', '', 'string'],
    ['string', 'person-name', 'string'],
    ['string', 'date', 'date'],
    ['string', 'date-time', 'date-time'],
    ['string', 'image', 'image'],
    ['string', 'currency', 'string'],
    ['number', '', 'number'],
    ['number', 'currency', 'currency'],
    ['integer', 'percentage', 'percentage'],
    ['integer', 'quantity', 'quantity'],
    ['number', 'date', 'number'],
    ['boolean', '', 'boolean'],
    ['array', 'date', 'string'],
    ['object', '', 'string'],
  ])('(%s, %s) maps to %s', (type, format, mapped) => {
    expect(engineFieldType(type, format)).toBe(mapped);
  });
});

describe('labelsIgnored', () => {
  it('is false for plain text, including a string with an unknown format', () => {
    expect(labelsIgnored('string', '', LABELED)).toBe(false);
    expect(labelsIgnored('string', 'person-name', LABELED)).toBe(false);
  });

  it('is true for every field that does not print as plain text', () => {
    for (const [type, format] of [
      ['string', 'date'],
      ['string', 'date-time'],
      ['string', 'image'],
      ['number', ''],
      ['integer', 'currency'],
      ['boolean', ''],
    ]) {
      expect(labelsIgnored(type, format, LABELED)).toBe(true);
    }
  });

  it('counts the labeled form with an empty label, and never a bare-only list', () => {
    expect(labelsIgnored('number', '', EMPTY_LABEL)).toBe(true);
    expect(labelsIgnored('number', '', BARE)).toBe(false);
  });
});

describe('memberMismatch', () => {
  it('flags a member whose value is not of the field type', () => {
    expect(memberMismatch('string', 1)).toBe(true);
    expect(memberMismatch('string', '1')).toBe(false);
    expect(memberMismatch('number', '1')).toBe(true);
    expect(memberMismatch('number', 1.5)).toBe(false);
    expect(memberMismatch('integer', 1.5)).toBe(true);
    expect(memberMismatch('integer', 2)).toBe(false);
    expect(memberMismatch('integer', 'x')).toBe(true);
    expect(memberMismatch('boolean', 'true')).toBe(true);
    expect(memberMismatch('boolean', false)).toBe(false);
  });
});
