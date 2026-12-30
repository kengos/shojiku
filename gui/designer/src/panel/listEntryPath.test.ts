// Which paths end in an entry of a named list, and which map holds that list.

import { describe, expect, it } from 'vitest';
import { listEntryPath, segmentsOf } from './listEntryPath';

const TABLE = 'sections.body.items[0]';
const RULES = ['row', 'conditionalStyles'];

describe('listEntryPath', () => {
  it('answers the map that holds the list, and the index', () => {
    expect(listEntryPath(`${TABLE}.columns[2]`, ['columns'])).toEqual({
      ownerPath: TABLE,
      index: 2,
    });
    expect(listEntryPath(`${TABLE}.row.conditionalStyles[1]`, RULES)).toEqual({
      ownerPath: TABLE,
      index: 1,
    });
  });

  it.each([
    ['the list itself', `${TABLE}.row.conditionalStyles`],
    ['something in the entry', `${TABLE}.row.conditionalStyles[0].style`],
    ['another list', `${TABLE}.columns[0]`],
    ['a list of that name under another key', `${TABLE}.header.conditionalStyles[0]`],
    ['another list under the first key', `${TABLE}.row.rules[0]`],
    ['an entry of an entry', `${TABLE}.row[1][0]`],
    ['a path with no holder', 'row.conditionalStyles[0]'],
    ['a path shorter than that', 'conditionalStyles[0]'],
    ['an empty path', ''],
    ['a path that does not parse', 'not a path ['],
  ])('answers null for %s', (_, path) => {
    expect(listEntryPath(path, RULES)).toBeNull();
  });
});

describe('segmentsOf', () => {
  it('answers the segments, or undefined for a path that does not parse', () => {
    expect(segmentsOf('styles.a')).toEqual([
      { kind: 'key', key: 'styles' },
      { kind: 'key', key: 'a' },
    ]);
    expect(segmentsOf('not a path [')).toBeUndefined();
  });
});
