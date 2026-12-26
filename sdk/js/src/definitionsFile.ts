/**
 * Which file of a template holds its definitions, and whether it must be there.
 *
 * A calculation over the configured value: nothing here touches the file system
 * (`templateRoot.ts` reads the file). A name nobody set is `definitions.yml`,
 * which a template may leave out. A name somebody set is required,
 * `definitions.yml` included: a misspelled name that read as "no definitions"
 * would silently switch off the checks they exist for.
 *
 * An unusable name throws `UsageError`, unlike an unusable template name. A
 * template name arrives with a request; this one is the application's own
 * setting, and is best reported where the client is built.
 */

import { bounded, UsageError } from './errors.js';
import { refusal } from './nameRules.js';

const DEFAULT_NAME = 'definitions.yml';

// What counts as blank: ASCII whitespace and the ideographic space. A list of
// its own because each language's `trim` removes a different set, and a name
// has to be usable, or not, in all seven SDKs alike.
const BLANKS = ' \t\n\v\f\r\u3000';

/** The name of the definitions file, and whether it is required. */
export class DefinitionsFile {
  readonly name: string;
  readonly required: boolean;

  /** `configured` is the setting as given, null or undefined when nobody gave one. */
  constructor(configured: unknown) {
    this.required = configured !== null && configured !== undefined;
    this.name = this.required ? checked(configured) : DEFAULT_NAME;
  }
}

function checked(name: unknown): string {
  if (typeof name !== 'string') {
    throw new UsageError(`a definitions file name must be a string; got ${typeof name}`);
  }
  if (only(name, BLANKS)) {
    throw new UsageError('a definitions file name must not be empty');
  }

  const reason = refusal(name) ?? nothingLeft(name);
  if (reason !== null) {
    throw new UsageError(`\`${bounded(name)}\` is not a definitions file name: ${reason}`);
  }
  return name;
}

// `.` and `..` name directories, and Windows drops trailing dots and spaces, so
// a name made of nothing else names no file.
function nothingLeft(name: string): string | null {
  return only(name, `.${BLANKS}`)
    ? 'nothing is left of it once trailing dots and spaces are removed'
    : null;
}

function only(name: string, characters: string): boolean {
  return [...name].every((character) => characters.includes(character));
}
