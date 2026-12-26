/**
 * Which names are one plain file-system segment on EVERY platform.
 *
 * A calculation and nothing else: a name goes in, and the explanation of why it
 * is refused — or null — comes out. What a refusal MEANS belongs to the caller,
 * and so does the check for a blank name.
 *
 * **The rules are the union across platforms, not the host's.** Windows is a
 * first-class target (it is what the .NET SDK's market runs on), so a backslash
 * is a separator, `C:name` is drive-relative, `\\host\share` is a UNC path and
 * `CON`/`NUL` are reserved devices — every one of them refused on EVERY
 * platform. A name that is valid on one machine is valid on all of them, which
 * is the only way the same application deploys to both.
 */

/**
 * Reserved DOS device names. Windows resolves these no matter what directory
 * you are in and no matter what extension you append.
 */
const DEVICES = new Set([
  'CON',
  'PRN',
  'AUX',
  'NUL',
  ...Array.from({ length: 9 }, (_, index) => `COM${index + 1}`),
  ...Array.from({ length: 9 }, (_, index) => `LPT${index + 1}`),
]);

// A name is ONE segment. Refusing both separators outright subsumes traversal,
// absolute paths and nested lookups in a single rule — the simplest thing six
// other SDKs can mirror without drifting.
const SEPARATORS = /[/\\]/;
const DRIVE_RELATIVE = /^[A-Za-z]:/;
// biome-ignore lint/suspicious/noControlCharactersInRegex: refusing control characters is the point, so the class must contain them
const CONTROL = /[\x00-\x1f\x7f]/;
const TRAILING_DOTS_AND_SPACES = /[.\s]+$/;

/**
 * Trailing dots and spaces are STRIPPED by Windows before it resolves a name,
 * so `CON.` and `"CON "` are the CON device just as `CON` is. Without that
 * strip they slip past this rule and are refused later, by containment — still
 * refused, but with a message about a missing template rather than about a
 * reserved name.
 */
function isDevice(name: string): boolean {
  const stem = name.split('.')[0].replace(TRAILING_DOTS_AND_SPACES, '');
  return DEVICES.has(stem.toUpperCase());
}

/** Each rule, what fires it, and what a caller is told when it does. */
const RULES: ReadonlyArray<readonly [(name: string) => boolean, string]> = [
  [
    (name) => SEPARATORS.test(name),
    'a name is one segment, so `/` and `\\` are never part of it ' +
      '(which is also what makes `..` traversal impossible)',
  ],
  [(name) => CONTROL.test(name), 'it contains a control character'],
  [
    (name) => DRIVE_RELATIVE.test(name),
    'it is drive-relative, which Windows resolves against that drive’s current directory',
  ],
  [isDevice, 'it is a reserved device name on Windows'],
];

/** Why `name` is refused, or null when no rule refuses it. */
export function refusal(name: string): string | null {
  return RULES.find(([fires]) => fires(name))?.[1] ?? null;
}
