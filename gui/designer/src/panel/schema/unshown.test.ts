// Tests for unshown.ts: the short words for a value that cannot be shown, in each
// language. What each row and each closed section says is held by the suites of those.

import { expect, it } from 'vitest';
import { DEFAULT_CATALOG } from '../../i18n/catalog';
import { translate } from '../../i18n/render';
import type { Translate } from '../styleLabels';
import { unshownSetting } from './unshown';

it.each([
  ['en', 'X (one per side)', "X (can't be shown here)"],
  ['ja', 'X（辺ごと）', 'X（表示できない値）'],
  ['zh-cn', 'X（各边分别设置）', 'X（此处无法显示）'],
  ['zh-tw', 'X（各邊分別設定）', 'X（此處無法顯示）'],
  ['fil', 'X (iba-iba bawat gilid)', 'X (hindi maipapakita rito)'],
  ['hi', 'X (हर किनारे का अलग)', 'X (यहाँ दिखाया नहीं जा सकता)'],
] as const)('names the setting and why in %s', (locale, sides, value) => {
  const t: Translate = (key, args) => translate(DEFAULT_CATALOG, [locale], key, locale, args);
  expect(unshownSetting(t, 'sides', 'X')).toBe(sides);
  expect(unshownSetting(t, 'value', 'X')).toBe(value);
});
