// The style keys the engine has had so far. A test that compares a list read from
// the key catalog with a literal leaves out the others (`known`): a key the engine
// drops, renames or moves then fails the test, and one it adds does not.

export const STYLE_KEY_NAMES: readonly string[] = [
  'fontSize',
  'fontFamily',
  'lineHeight',
  'color',
  'textAlign',
  'verticalAlign',
  'lineBreak',
  'textSpacingTrim',
  'hangingPunctuation',
  'backgroundColor',
  'borderWidth',
  'borderColor',
  'borderStyle',
  'borderRadius',
  'textOverflow',
  'fontWeight',
  'fontStyle',
  'letterSpacing',
  'overflow',
  'opacity',
  'textDecoration',
  'writingMode',
  'textOrientation',
  'textCombineUpright',
];

export function known(keys: readonly string[]): readonly string[] {
  return keys.filter((key) => STYLE_KEY_NAMES.includes(key));
}
