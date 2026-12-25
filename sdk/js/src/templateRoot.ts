/**
 * Resolving a template NAME to the sources behind it.
 *
 * A name is an identifier, never a path. A bundle format will take this lookup
 * over later, so nothing outside this class may assume a directory is how names
 * resolve — callers ask for `"receipt_ja"` and get sources back.
 *
 * What a name may look like is `nameRules.ts`, the same on every platform.
 */

import { readFile, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
import { bounded } from './errors.js';
import { refusal } from './nameRules.js';
import type { Sources } from './sources.js';

const TEMPLATE_FILE = 'templates.yml';
const DEFINITIONS_FILE = 'definitions.yml';

/**
 * A refused name or an unreadable template.
 *
 * Rejection is an exception INSIDE this class and a failed result outside it —
 * a hostile template name is a fact about the request, not a bug in the calling
 * program.
 */
export class RejectedError extends Error {
  readonly kind: string;
  readonly causeMessage: string | null;

  constructor(kind: string, message: string, causeMessage: string | null = null) {
    super(message);
    this.name = 'RejectedError';
    this.kind = kind;
    this.causeMessage = causeMessage;
  }
}

/** One configured root, and the only thing that turns names into sources. */
export class TemplateRoot {
  readonly path: string;

  constructor(path: string) {
    this.path = path;
  }

  /** Resolve `name`, or throw `RejectedError` naming why it will not. */
  async resolve(name: string): Promise<Sources> {
    reject(name);
    const real = await this.contained(join(this.path, name));
    return {
      template: await read(join(real, TEMPLATE_FILE)),
      definitions: await optional(join(real, DEFINITIONS_FILE)),
      assetsDir: real,
    };
  }

  private async contained(directory: string): Promise<string> {
    let real: string | null;
    try {
      real = await this.realPathInside(directory);
    } catch (error) {
      throw new RejectedError('template_not_found', 'no template by that name', String(error));
    }

    if (real !== null) {
      return real;
    }

    throw new RejectedError(
      'template_escapes_root',
      'the template resolves outside the template root',
    );
  }

  /**
   * The check a name-shape rule cannot make.
   *
   * After following whatever the filesystem has there, is the answer still
   * inside the root? A symlink is what this exists for — it passes every name
   * rule and still points out.
   *
   * The real path when it is inside, null when it is not. `realpath` rejects
   * for a path that is not there, which each caller names.
   */
  private async realPathInside(path: string): Promise<string | null> {
    const root = await realpath(this.path);
    const real = await realpath(path);

    // Structural, not a prefix compare: a sibling `root-evil` beats the latter.
    // The way out is a first SEGMENT that is `..`; a directory in the root may
    // have a name that only starts with those two characters.
    const inside = relative(root, real);
    return inside.split(sep)[0] !== '..' && !isAbsolute(inside) ? real : null;
  }
}

/**
 * A BLANK name stays a refused request: it can arrive straight from a form
 * field. A name that is not a string at all is programmer misuse and is caught
 * one layer up, before this ever runs.
 */
function reject(name: string): void {
  if (name.trim() === '') {
    throw new RejectedError('template_name', 'a template name must not be empty');
  }

  const explanation = refusal(name);
  if (explanation !== null) {
    throw new RejectedError(
      'template_name',
      `\`${bounded(name)}\` is not a template name: ${explanation}`,
    );
  }
}

async function read(path: string): Promise<string> {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    throw new RejectedError('template_unreadable', 'the template could not be read', String(error));
  }
}

/**
 * The definitions file, which a template need not have.
 *
 * ABSENCE is what makes it optional — not unreadability. Only "no such file"
 * means there are none; anything else is a deployment problem, and swallowing
 * it would render the document as though it declared no schema at all.
 *
 * Testing the two apart is why this branches on the ERRNO rather than on an
 * `isFile()` probe: a probe reports a directory-where-a-file-belongs as
 * absent, which is the very case a gate container running as root can produce
 * and a `chmod` cannot.
 */
async function optional(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw new RejectedError(
      'template_unreadable',
      'the definitions file could not be read',
      String(error),
    );
  }
}
