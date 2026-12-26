/**
 * Naming the definitions file of a template root, driven from the client: the
 * file a template's definitions are read from, and what happens when it is not
 * there. A name nobody set and a name somebody set differ in more than the
 * name — the second makes the file REQUIRED — so both halves are here.
 */

import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  Client,
  type ClientOptions,
  configure,
  type DocumentArtifact,
  type Failure,
  type Result,
  resetConfiguration,
  UsageError,
} from '../src/index.js';
import { decodingReason, systemReason } from '../src/templateRoot.js';
import { makeClient, sourceTemplate, textItem } from './support/fixtures.js';

// The template binds `customer.rank`. NARROW does not declare it, so a render
// that USED these definitions is refused with exactly the diagnostics below,
// while a render that used none, or WIDE, has nothing to say.
const TEMPLATE = sourceTemplate(textItem('customer.rank'));
const NARROW =
  '{"version":"0.2.0","type":"object","properties":{"customer":{"type":"object",' +
  '"properties":{"name":{"type":"string","title":"名前"}}}}}';
const WIDE =
  '{"version":"0.2.0","type":"object","properties":{"customer":{"type":"object",' +
  '"properties":{"name":{"type":"string"},"rank":{"type":"string"}}}}}';
// 名前 in Shift_JIS, which node cannot encode.
const SHIFT_JIS = Buffer.concat(
  NARROW.split('名前').flatMap((part, index) =>
    index === 0 ? [Buffer.from(part)] : [Buffer.from([0x96, 0xbc, 0x91, 0x4f]), Buffer.from(part)],
  ),
);

const NOT_REGULAR = 'the file is not a regular file';
const NOT_UTF8 = 'the file is not valid UTF-8';
const NO_SUCH_FILE = 'ENOENT: no such file or directory';

let dir: string;
let root: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'shojiku-definitions-'));
  root = join(dir, 'root');
  await put('root/receipt/templates.yml', TEMPLATE);
});

afterEach(async () => {
  resetConfiguration();
  await rm(dir, { recursive: true, force: true });
});

async function put(path: string, content: string | Buffer): Promise<string> {
  const file = join(dir, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, content);
  return file;
}

async function link(target: string, path: string): Promise<void> {
  const file = join(dir, path);
  await mkdir(dirname(file), { recursive: true });
  await symlink(target, file);
}

function render(client: Client): Promise<Result<DocumentArtifact>> {
  return client.generate('receipt', { customer: { name: 'Yamada Shoji K.K.', rank: 'gold' } });
}

function generate(options: ClientOptions = {}): Promise<Result<DocumentArtifact>> {
  return render(makeClient({ templates: root, ...options }));
}

function named(definitionsFile: string): Promise<Result<DocumentArtifact>> {
  return generate({ definitionsFile });
}

function expectNarrowUsed(result: Result<DocumentArtifact>): void {
  expect(result.failed).toBe(true);
  expect(result.failure?.kind).toBe('document');
  expect(result.diagnostics.map((d) => [d.code, d.path, d.severity])).toEqual([
    ['params_unknown_key', null, 'warning'],
    ['unknown_data_key', 'sections.body.items[0]', 'error'],
  ]);
}

function expectNothingUndeclared(result: Result<DocumentArtifact>): void {
  expect(result.success).toBe(true);
  expect(result.diagnostics).toEqual([]);
}

function whole(failure: Failure | null) {
  const cause = failure?.cause;
  return [
    failure?.step,
    failure?.kind,
    failure?.message,
    cause ? [cause.step, cause.kind, cause.cause] : null,
  ];
}

function expectUnreadable(result: Result<DocumentArtifact>, name: string, reason: string): void {
  expect(result.failed).toBe(true);
  expect(result.diagnostics).toEqual([]);
  expect(whole(result.failure)).toEqual([
    'generate',
    'definitions_unreadable',
    `the definitions file \`${name}\` could not be read`,
    ['generate', 'io', null],
  ]);
  expect(result.failure?.cause?.message).toContain(reason);
}

/** The same for a `definitions.yml` nobody named, which has a kind of its own. */
function expectUnreadableUnnamed(result: Result<DocumentArtifact>): void {
  expect(result.failed).toBe(true);
  expect(result.diagnostics).toEqual([]);
  expect(whole(result.failure)).toEqual([
    'generate',
    'template_unreadable',
    'the definitions file could not be read',
    ['generate', 'io', null],
  ]);
}

function expectEscape(result: Result<DocumentArtifact>): void {
  expect(result.failed).toBe(true);
  expect(result.diagnostics).toEqual([]);
  expect(whole(result.failure)).toEqual([
    'generate',
    'definitions_escapes_root',
    'the definitions file resolves outside the template root',
    null,
  ]);
}

describe('when no name is set', () => {
  it('uses definitions.yml', async () => {
    await put('root/receipt/definitions.yml', NARROW);

    expectNarrowUsed(await generate());
  });

  it('renders without definitions when there is no definitions.yml', async () => {
    expectNothingUndeclared(await generate());
  });

  it('does not go looking for a file by another name', async () => {
    await put('root/receipt/definitions.json', NARROW);

    expectNothingUndeclared(await generate());
  });

  it('follows a relative link to a file elsewhere in the root', async () => {
    await put('root/_shared/definitions.yml', NARROW);
    await link('../_shared/definitions.yml', 'root/receipt/definitions.yml');

    expectNarrowUsed(await generate());
  });

  it('follows an absolute link, through a root that is a link itself', async () => {
    await link(await put('root/_shared/definitions.yml', NARROW), 'root/receipt/definitions.yml');
    await link('root', 'current');

    expectNarrowUsed(await generate({ templates: join(dir, 'current') }));
  });

  it.each(['outside', 'root-evil'])('refuses a link to a file in %s', async (outside) => {
    await link(await put(`${outside}/definitions.yml`, NARROW), 'root/receipt/definitions.yml');

    expectEscape(await generate());
  });

  it('refuses a relative link out of the root', async () => {
    await put('outside/definitions.yml', NARROW);
    await link('../../outside/definitions.yml', 'root/receipt/definitions.yml');

    expectEscape(await generate());
  });

  it('refuses a link that leaves the root through another link', async () => {
    await put('outside/definitions.yml', NARROW);
    await link('../outside', 'root/hop');
    await link('../hop/definitions.yml', 'root/receipt/definitions.yml');

    expectEscape(await generate());
  });

  it('refuses a link to a directory outside the root', async () => {
    await put('outside/x', '');
    await link('../../outside', 'root/receipt/definitions.yml');

    expectEscape(await generate());
  });

  it('has no definitions when there is nothing where the link leads', async () => {
    await link('../../outside/nowhere.yml', 'root/receipt/definitions.yml');

    expectNothingUndeclared(await generate());
  });

  // Something is there and it cannot be read, which is not the same as none.
  it.each([
    ['a link to itself', 'definitions.yml'],
    ['a link through a file', 'templates.yml/definitions.yml'],
    ['a link to a directory in the root', '../receipt'],
  ])('refuses %s as unreadable', async (_, target) => {
    await link(target, 'root/receipt/definitions.yml');

    expectUnreadableUnnamed(await generate());
  });

  it('refuses a directory as unreadable', async () => {
    await mkdir(join(root, 'receipt/definitions.yml'));

    expectUnreadableUnnamed(await generate());
  });

  it.each([null, undefined])('treats %s as not set', async (definitionsFile) => {
    await put('root/receipt/definitions.yml', NARROW);
    configure({ definitionsFile });

    expectNarrowUsed(await generate({ definitionsFile }));
  });
});

describe('when a name is set', () => {
  it('uses the file by that name', async () => {
    await put('root/receipt/definitions.json', NARROW);

    expectNarrowUsed(await named('definitions.json'));
  });

  it('renders a template that keeps to what the file declares', async () => {
    await put('root/receipt/definitions.json', WIDE);

    expectNothingUndeclared(await named('definitions.json'));
  });

  it('ignores a definitions.yml beside it', async () => {
    await put('root/receipt/definitions.json', NARROW);
    await put('root/receipt/definitions.yml', WIDE);

    expectNarrowUsed(await named('definitions.json'));
  });

  it('does not fall back to definitions.yml when the named file is missing', async () => {
    await put('root/receipt/definitions.yml', WIDE);

    expectUnreadable(await named('definitions.json'), 'definitions.json', NO_SUCH_FILE);
  });

  // Naming the default is how an application says "required".
  it('requires definitions.yml once it is named', async () => {
    expectUnreadable(await named('definitions.yml'), 'definitions.yml', NO_SUCH_FILE);
  });

  it('reports the template first when neither file can be read', async () => {
    await unlink(join(root, 'receipt/templates.yml'));

    expect(whole((await named('definitions.json')).failure)).toEqual([
      'generate',
      'template_unreadable',
      'the template could not be read',
      ['generate', 'io', null],
    ]);
  });

  it('accepts UTF-8 with a byte order mark', async () => {
    await put('root/receipt/definitions.json', `\ufeff${NARROW}`);

    expectNarrowUsed(await named('definitions.json'));
  });
});

// A named file reaches the engine as the same text an unnamed one does.
it('passes the text on as an unnamed file is', async () => {
  const written = '\ufeffa: 1\r\nb: 2\r\n';
  await put('root/receipt/definitions.yml', written);
  const read = async (definitionsFile: string | null) => {
    const client = makeClient({ templates: root, definitionsFile });
    return (await client.templateRoot?.resolve('receipt'))?.definitions;
  };

  expect([await read('definitions.yml'), await read(null)]).toEqual([written, written]);
});

// The gate runs as root, which ignores permission bits, so "unreadable" is made
// out of a directory rather than out of a mode.
describe('a named file that cannot be read', () => {
  it('refuses a directory', async () => {
    await mkdir(join(root, 'receipt/definitions.json'));

    expectUnreadable(await named('definitions.json'), 'definitions.json', NOT_REGULAR);
  });

  // Opening a FIFO nobody writes to blocks, so it has to be refused unopened.
  it('refuses a FIFO without opening it', { timeout: 10_000 }, async () => {
    execFileSync('mkfifo', [join(root, 'receipt/definitions.json')]);

    expectUnreadable(await named('definitions.json'), 'definitions.json', NOT_REGULAR);
  });

  it('bounds the name it echoes back', async () => {
    expectUnreadable(await named('x'.repeat(100)), 'x'.repeat(80), NO_SUCH_FILE);
  });

  it('refuses a dangling link', async () => {
    await link('nowhere.json', 'root/receipt/definitions.json');

    expectUnreadable(await named('definitions.json'), 'definitions.json', NO_SUCH_FILE);
  });

  // There is nothing outside the root to have resolved to.
  it('calls a dangling link out of the root unreadable', async () => {
    await link('../../outside/nowhere.json', 'root/receipt/definitions.json');

    expectUnreadable(await named('definitions.json'), 'definitions.json', NO_SUCH_FILE);
  });

  it('refuses a link that never ends', async () => {
    await link('definitions.json', 'root/receipt/definitions.json');

    expectUnreadable(await named('definitions.json'), 'definitions.json', 'ELOOP');
  });

  it('refuses a file in Shift_JIS', async () => {
    await put('root/receipt/definitions.json', SHIFT_JIS);

    expectUnreadable(await named('definitions.json'), 'definitions.json', NOT_UTF8);
  });

  it('refuses a file in UTF-16 with a byte order mark', async () => {
    await put('root/receipt/definitions.json', Buffer.from(`\ufeff${NARROW}`, 'utf16le'));

    expectUnreadable(await named('definitions.json'), 'definitions.json', NOT_UTF8);
  });
});

describe('a named file that is a link', () => {
  it('follows a relative link to a file elsewhere in the root', async () => {
    await put('root/_shared/definitions.json', NARROW);
    await link('../_shared/definitions.json', 'root/receipt/definitions.json');

    expectNarrowUsed(await named('definitions.json'));
  });

  it('follows an absolute link to a file elsewhere in the root', async () => {
    await link(await put('root/_shared/definitions.json', NARROW), 'root/receipt/definitions.json');

    expectNarrowUsed(await named('definitions.json'));
  });

  it('refuses a link to the root itself', async () => {
    await link('..', 'root/receipt/definitions.json');

    expectUnreadable(await named('definitions.json'), 'definitions.json', NOT_REGULAR);
  });

  it('refuses a link out of the root', async () => {
    await link(await put('outside/definitions.json', NARROW), 'root/receipt/definitions.json');

    expectEscape(await named('definitions.json'));
  });

  it('refuses a link to a directory outside the root', async () => {
    await put('outside/x', '');
    await link(join(dir, 'outside'), 'root/receipt/definitions.json');

    expectEscape(await named('definitions.json'));
  });

  it('refuses a definitions.yml that links out of the root once it is named', async () => {
    await link(await put('outside/definitions.yml', NARROW), 'root/receipt/definitions.yml');

    expectEscape(await named('definitions.yml'));
  });

  it('refuses a link into a sibling sharing the root’s prefix', async () => {
    await link(await put('root-evil/definitions.json', NARROW), 'root/receipt/definitions.json');

    expectEscape(await named('definitions.json'));
  });
});

describe('the shape of the root', () => {
  it.each([
    ['root', '.'],
    ['', 'root/'],
  ])('accepts a root written relatively (from %j as %j)', async (from, templates) => {
    await link(await put('root/_shared/definitions.json', NARROW), 'root/receipt/definitions.json');
    // Restored before anything else runs: vitest runs this file's tests one at
    // a time in a process of their own.
    const before = process.cwd();
    const client = makeClient({ templates, definitionsFile: 'definitions.json' });
    process.chdir(join(dir, from));
    try {
      expectNarrowUsed(await render(client));
    } finally {
      process.chdir(before);
    }
  });
});

describe('where the name comes from', () => {
  beforeEach(async () => {
    await put('root/receipt/narrow.json', NARROW);
    await put('root/receipt/wide.json', WIDE);
  });

  it('takes the configured name when the client is given none', async () => {
    configure({ definitionsFile: 'narrow.json' });

    expectNarrowUsed(await generate());
  });

  it('prefers the client’s own name to the configured one', async () => {
    configure({ definitionsFile: 'narrow.json' });

    expectNothingUndeclared(await named('wide.json'));
  });

  it('uses the name on a strict client', async () => {
    expectNarrowUsed(await generate({ definitionsFile: 'narrow.json', strict: true }));
  });

  it('uses the name with the root from SHOJIKU_TEMPLATE_ROOT', async () => {
    const before = process.env.SHOJIKU_TEMPLATE_ROOT;
    process.env.SHOJIKU_TEMPLATE_ROOT = root;
    try {
      expectNarrowUsed(
        await generate({ templates: null, definitionsFile: 'narrow.json', env: true }),
      );
    } finally {
      if (before === undefined) {
        delete process.env.SHOJIKU_TEMPLATE_ROOT;
      } else {
        process.env.SHOJIKU_TEMPLATE_ROOT = before;
      }
    }
  });
});

/** What a client with this name, and no engine to open, is refused with. */
function refused(definitionsFile: unknown): [unknown, string] {
  try {
    new Client({ definitionsFile: definitionsFile as string, library: '/nonexistent', env: false });
  } catch (error) {
    return [(error as Error).constructor, (error as Error).message];
  }
  return [null, 'accepted'];
}

const SEPARATOR =
  'a name is one segment, so `/` and `\\` are never part of it ' +
  '(which is also what makes `..` traversal impossible)';
const CONTROL = 'it contains a control character';
const DRIVE = 'it is drive-relative, which Windows resolves against that drive’s current directory';
const DEVICE = 'it is a reserved device name on Windows';
const NOTHING_LEFT = 'nothing is left of it once trailing dots and spaces are removed';

// The name is an application's setting rather than a request, so a bad one is
// misuse, raised where the client is built: before the engine is opened, and
// whether or not a template root is configured.
describe('names it refuses', () => {
  it.each([
    ['a POSIX absolute path', '/etc/passwd', '/etc/passwd', SEPARATOR],
    ['a Windows absolute path', 'C:\\Windows\\system32', 'C:\\Windows\\system32', SEPARATOR],
    ['a drive-relative name', 'C:receipt', 'C:receipt', DRIVE],
    ['a UNC path', '\\\\host\\share', '\\\\host\\share', SEPARATOR],
    ['parent traversal', '../definitions.yml', '../definitions.yml', SEPARATOR],
    ['traversal in the middle', 'receipt/../../etc', 'receipt/../../etc', SEPARATOR],
    ['a nested POSIX path', 'business/receipt', 'business/receipt', SEPARATOR],
    ['a nested Windows path', 'business\\receipt', 'business\\receipt', SEPARATOR],
    ['an embedded NUL', 'rec\x00eipt', 'receipt', CONTROL],
    ['a newline', 'receipt\nextra', 'receiptextra', CONTROL],
    ['a DEL character', 'rec\x7feipt', 'receipt', CONTROL],
    // Nothing is left of this one either; the control character is said first.
    ['dots and a newline', '..\n', '..', CONTROL],
    ['the CON device', 'CON', 'CON', DEVICE],
    ['a lowercase device', 'nul', 'nul', DEVICE],
    ['a device with an extension', 'PRN.yml', 'PRN.yml', DEVICE],
    ['a numbered serial device', 'COM1', 'COM1', DEVICE],
    ['a numbered printer device', 'LPT9', 'LPT9', DEVICE],
    ['a device with a trailing dot', 'CON.', 'CON.', DEVICE],
    ['a device with a trailing space', 'CON ', 'CON ', DEVICE],
    ['the current directory', '.', '.', NOTHING_LEFT],
    ['the parent directory', '..', '..', NOTHING_LEFT],
    ['nothing but dots', '...', '...', NOTHING_LEFT],
    ['nothing but dots and spaces', '. . ', '. . ', NOTHING_LEFT],
    ['nothing but a dot and an ideographic space', '.\u3000', '.\u3000', NOTHING_LEFT],
    ['a long name, bounded', `${'x'.repeat(200)}/`, 'x'.repeat(80), SEPARATOR],
  ])('refuses %s', (_, name, echoed, reason) => {
    expect(refused(name)).toEqual([
      UsageError,
      `\`${echoed}\` is not a definitions file name: ${reason}`,
    ]);
  });

  // One list of blanks for every SDK, rather than each language's own.
  it.each([
    ['an empty name', ''],
    ['a name of spaces', '   '],
    ['a name of ASCII whitespace', ' \t\n\v\f\r'],
    ['a name of ideographic spaces', '\u3000\u3000'],
  ])('refuses %s as empty', (_, name) => {
    expect(refused(name)).toEqual([UsageError, 'a definitions file name must not be empty']);
  });

  it.each([
    ['number', 7],
    ['boolean', false],
    ['object', ['definitions.json']],
    ['symbol', Symbol('definitions.json')],
  ])('refuses a value of type %s', (type, value) => {
    expect(refused(value)).toEqual([
      UsageError,
      `a definitions file name must be a string; got ${type}`,
    ]);
  });

  it('refuses a configured name when a client is built, not when it is set', () => {
    configure({ definitionsFile: '..' });

    expect(refused(undefined)).toEqual([
      UsageError,
      `\`..\` is not a definitions file name: ${NOTHING_LEFT}`,
    ]);
  });
});

// What the rules above must not catch: dots and spaces are refused only when
// nothing else is there.
describe('names it accepts', () => {
  // U+00A0 is blank to `String.trim`, and is not on the contract's list.
  it.each(['.definitions', '..definitions.json', 'my definitions.json', '定義.json', '\u00a0'])(
    'reads %j',
    async (name) => {
      await put(`root/receipt/${name}`, NARROW);

      expectNarrowUsed(await named(name));
    },
  );

  // The constructor takes it, so it is the missing file that is reported.
  it('looks for a name that is only a no-break space', async () => {
    expectUnreadable(await named('\u00a0'), '\u00a0', NO_SUCH_FILE);
  });
});

// What a failed read of a named file may be turned into. The rest is a fault in
// this package or in node, and has to reach the caller as it is.
describe('why a named file was not read', () => {
  it('is the error itself for a system error', () => {
    const error = Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' });

    expect(systemReason(error)).toBe('Error: EACCES: permission denied');
  });

  it.each([
    ['an error with no code', new Error('a bug')],
    ['an error whose code is not a string', Object.assign(new Error('a bug'), { code: 7 })],
    ['a value that is not an error', { code: 'EACCES' }],
    ['nothing', undefined],
  ])('rethrows %s', (_, thrown) => {
    expect(thrownBy(() => systemReason(thrown))).toBe(thrown);
  });

  it('is the encoding for a TypeError from the decoder', () => {
    expect(decodingReason(new TypeError('The encoded data was not valid'))).toBe(NOT_UTF8);
  });

  it.each([
    ['another error', new RangeError('too long')],
    ['a value that is not an error', 'too long'],
  ])('rethrows %s from the decoder', (_, thrown) => {
    expect(thrownBy(() => decodingReason(thrown))).toBe(thrown);
  });
});

function thrownBy(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  throw new Error('nothing was thrown');
}
