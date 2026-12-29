// The sentence for each code a refused edit carries: an alias has its own, the
// other codes share one, every catalog says both, and a surface under the bar
// leaves the alias to it.
import { describe, expect, it } from 'vitest';
import { en } from '../i18n/catalog/en';
import { fil } from '../i18n/catalog/fil';
import { hi } from '../i18n/catalog/hi';
import { ja } from '../i18n/catalog/ja';
import { zhCn } from '../i18n/catalog/zh-cn';
import { zhTw } from '../i18n/catalog/zh-tw';
import { EDIT_REFUSAL_KEY, refusalKeyUnderBar } from './editRefusal';

describe('EDIT_REFUSAL_KEY', () => {
  it('names an alias by its own sentence and every other code by the shared one', () => {
    expect(EDIT_REFUSAL_KEY).toEqual({
      aliased: 'edit.notice.aliased',
      path_not_found: 'edit.notice.refused',
      not_a_map: 'edit.notice.refused',
      not_a_seq: 'edit.notice.refused',
      key_not_found: 'edit.notice.refused',
      index_out_of_range: 'edit.notice.refused',
      invalid_value: 'edit.notice.refused',
    });
  });

  it.each([
    ['en', en],
    ['ja', ja],
    ['fil', fil],
    ['hi', hi],
    ['zh-tw', zhTw],
    ['zh-cn', zhCn],
  ])('has two different sentences in %s', (_locale, catalog) => {
    const aliased = catalog.chrome['edit.notice.aliased'];
    const refused = catalog.chrome['edit.notice.refused'];
    expect(aliased.length).toBeGreaterThan(0);
    expect(refused.length).toBeGreaterThan(0);
    expect(refused).not.toBe(aliased);
  });
});

describe('refusalKeyUnderBar', () => {
  it('leaves an alias to the bar and says every other code', () => {
    expect(refusalKeyUnderBar('aliased')).toBeNull();
    expect(
      (
        [
          'path_not_found',
          'not_a_map',
          'not_a_seq',
          'key_not_found',
          'index_out_of_range',
          'invalid_value',
        ] as const
      ).map(refusalKeyUnderBar),
    ).toEqual([
      'edit.notice.refused',
      'edit.notice.refused',
      'edit.notice.refused',
      'edit.notice.refused',
      'edit.notice.refused',
      'edit.notice.refused',
    ]);
  });
});
