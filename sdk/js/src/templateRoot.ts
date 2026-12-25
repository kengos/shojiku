/**
 * Resolving a template NAME to the sources behind it.
 *
 * A name is an identifier, never a path. A bundle format will take this lookup
 * over later, so nothing outside this class may assume a directory is how names
 * resolve — callers ask for `"receipt_ja"` and get sources back.
 *
 * What a name may look like is `nameRules.ts`, the same on every platform.
 * Which file holds the definitions, and whether it may be missing, is
 * `definitionsFile.ts`.
 */

import { readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
import { DefinitionsFile } from './definitionsFile.js';
import { bounded } from './errors.js';
import { refusal } from './nameRules.js';
import type { Sources } from './sources.js';

const TEMPLATE_FILE = 'templates.yml';

/**
 * A refused name or an unreadable file.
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

// The bytes as they are, never guessed at: a file in another encoding is refused
// rather than read as damaged text. `ignoreBOM` keeps a byte order mark in the
// text, as `readFile(path, 'utf8')` does.
const UTF8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/** One configured root, and the only thing that turns names into sources. */
export class TemplateRoot {
  readonly path: string;

  private readonly definitionsFile: DefinitionsFile;

  constructor(path: string, definitionsFile: DefinitionsFile = new DefinitionsFile(null)) {
    this.path = path;
    this.definitionsFile = definitionsFile;
  }

  /** Resolve `name`, or throw `RejectedError` naming why it will not. */
  async resolve(name: string): Promise<Sources> {
    reject(name);
    const real = await this.contained(join(this.path, name));
    return {
      template: await read(join(real, TEMPLATE_FILE)),
      definitions: await this.definitions(join(real, this.definitionsFile.name)),
      assetsDir: real,
    };
  }

  private definitions(path: string): Promise<string | null> {
    return this.definitionsFile.required ? this.required(path) : optional(path);
  }

  /**
   * A definitions file the application named. Read through the path the
   * containment check answered for, so what was checked is what is opened.
   */
  private async required(path: string): Promise<string> {
    let bytes: Buffer;
    try {
      const real = await this.inside(
        path,
        'definitions_escapes_root',
        'the definitions file resolves outside the template root',
      );
      // Asked before opening: opening a FIFO blocks until something writes to it.
      if (!(await stat(real)).isFile()) {
        throw this.unreadableDefinitions('the file is not a regular file');
      }
      bytes = await readFile(real);
    } catch (error) {
      // The two refusals above pass through: neither has a system error's code.
      throw this.unreadableDefinitions(systemReason(error));
    }

    try {
      return UTF8.decode(bytes);
    } catch (error) {
      throw this.unreadableDefinitions(decodingReason(error));
    }
  }

  private unreadableDefinitions(reason: string): RejectedError {
    return new RejectedError(
      'definitions_unreadable',
      `the definitions file \`${bounded(this.definitionsFile.name)}\` could not be read`,
      reason,
    );
  }

  private async contained(directory: string): Promise<string> {
    try {
      return await this.inside(
        directory,
        'template_escapes_root',
        'the template resolves outside the template root',
      );
    } catch (error) {
      throw refusalOr(error, 'template_not_found', 'no template by that name');
    }
  }

  /**
   * The check a name-shape rule cannot make.
   *
   * After following whatever the filesystem has there, is the answer still
   * inside the root? A symlink is what this exists for — it passes every name
   * rule and still points out.
   *
   * The real path when it is inside, and the refusal the caller gives when it is
   * not. `realpath` rejects for a path that is not there, which each caller names.
   */
  private async inside(path: string, kind: string, message: string): Promise<string> {
    const root = await realpath(this.path);
    const real = await realpath(path);

    // Structural, not a prefix compare: a sibling `root-evil` beats the latter.
    // The way out is a first SEGMENT that is `..`; a directory in the root may
    // have a name that only starts with those two characters.
    const inside = relative(root, real);
    if (inside.split(sep)[0] === '..' || isAbsolute(inside)) {
      throw new RejectedError(kind, message);
    }
    return real;
  }
}

/** A refusal already made, as it is; any other error as the cause of this one. */
function refusalOr(error: unknown, kind: string, message: string): RejectedError {
  return error instanceof RejectedError ? error : new RejectedError(kind, message, String(error));
}

/**
 * Why reading a named file failed, for a system error: an `Error` with a string
 * `code`. Anything else is a fault rather than a fact about the file, and is
 * rethrown as it is.
 */
export function systemReason(error: unknown): string {
  if (error instanceof Error && typeof (error as NodeJS.ErrnoException).code === 'string') {
    return String(error);
  }
  throw error;
}

/** The same for the decoder, which reports bytes it cannot read as a `TypeError`. */
export function decodingReason(error: unknown): string {
  if (error instanceof TypeError) {
    return 'the file is not valid UTF-8';
  }
  throw error;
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
