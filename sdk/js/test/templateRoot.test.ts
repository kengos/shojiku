/**
 * Template names are identifiers, not paths — one test per refused class.
 *
 * The rejection rules are the UNION across platforms, not this host's. Windows
 * is a first-class target, so a backslash is a separator, `C:name` is
 * drive-relative, `\\host\share` is a UNC path and `CON`/`NUL` are reserved
 * devices — every one of them refused on EVERY platform.
 *
 * Every refusal is a FAILED RESULT, never a throw: a hostile name is a fact
 * about the request, not a bug in the calling program.
 */

import { execFileSync, spawn } from 'node:child_process';
import {
  copyFile,
  mkdir,
  mkdtemp,
  readlink,
  realpath,
  symlink,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ECHO_LIMIT } from '../src/errors.js';
import { resetConfiguration } from '../src/index.js';
import { FIXTURE_TEMPLATES, makeClient } from './support/fixtures.js';

afterEach(resetConfiguration);

async function refused(name: string) {
  return makeClient().generate(name, {});
}

describe('refused name classes', () => {
  it('refuses an empty name', async () => {
    const result = await refused('');
    expect(result.failed).toBe(true);
    expect(result.failure?.kind).toBe('template_name');
  });

  it('refuses a blank-but-not-empty name', async () => {
    expect((await refused('   ')).failure?.kind).toBe('template_name');
  });

  it('refuses an absolute path', async () => {
    expect((await refused('/etc/passwd')).failure?.kind).toBe('template_name');
  });

  it('refuses a drive-relative name, which Windows resolves per drive', async () => {
    expect((await refused('C:receipt')).failure?.kind).toBe('template_name');
  });

  it('refuses a UNC path', async () => {
    expect((await refused('\\\\host\\share')).failure?.kind).toBe('template_name');
  });

  it('refuses `..` traversal', async () => {
    expect((await refused('../receipt')).failure?.kind).toBe('template_name');
  });

  it('refuses a forward separator', async () => {
    expect((await refused('nested/receipt')).failure?.kind).toBe('template_name');
  });

  it('refuses a backslash separator, on every platform', async () => {
    expect((await refused('nested\\receipt')).failure?.kind).toBe('template_name');
  });

  it('refuses a control character', async () => {
    expect((await refused('recei\x00pt')).failure?.kind).toBe('template_name');
    expect((await refused('recei\x1bpt')).failure?.kind).toBe('template_name');
  });

  it('reports a name longer than a file name may be as no template by that name', async () => {
    const failure = (await refused('x'.repeat(300))).failure;

    expect([failure?.step, failure?.kind, failure?.message, failure?.cause?.kind]).toEqual([
      'generate',
      'template_not_found',
      'no template by that name',
      'io',
    ]);
  });

  it('refuses reserved DOS device names, with or without an extension', async () => {
    expect((await refused('CON')).failure?.kind).toBe('template_name');
    expect((await refused('nul')).failure?.kind).toBe('template_name');
    expect((await refused('COM1.yml')).failure?.kind).toBe('template_name');
    // Windows STRIPS trailing dots and spaces before resolving, so these are
    // the CON device too.
    expect((await refused('CON.')).failure?.kind).toBe('template_name');
    expect((await refused('CON ')).failure?.kind).toBe('template_name');
  });

  it('bounds and strips the name it echoes back', async () => {
    const hostile = `${'a'.repeat(200)}\x07/x`;
    const message = (await refused(hostile)).failure?.message ?? '';

    // The invariant is about the ECHOED TEXT, not the whole message: the
    // explanation beside it is longer than some hostile names, so comparing
    // total lengths would measure the explanation instead of the cap.
    expect(message).not.toContain('\x07');
    expect(/a+/.exec(message)?.[0].length ?? 0).toBeLessThanOrEqual(ECHO_LIMIT);
  });

  it('does not resolve a prototype name through an inherited property', async () => {
    // A plain-object lookup table would answer `constructor` with an inherited
    // FUNCTION, which reads as a hit. These must all be ordinary misses.
    for (const name of ['constructor', '__proto__', 'toString']) {
      const result = await refused(name);
      expect(result.failed).toBe(true);
      expect(result.failure?.kind).toBe('template_not_found');
    }
  });
});

describe('containment', () => {
  it('reports a name that is shaped fine but absent', async () => {
    expect((await refused('nosuchtemplate')).failure?.kind).toBe('template_not_found');
  });

  it('carries the underlying cause under the refusal', async () => {
    const failure = (await refused('nosuchtemplate')).failure;

    expect(failure?.cause?.kind).toBe('io');
    // Outermost first, so a log shows the refusal before its reason.
    expect(failure?.causes.map((item) => item.kind)).toEqual(['template_not_found', 'io']);
  });

  it('does NOT follow a symlink that points outside the root', async () => {
    const base = await mkdtemp(join(tmpdir(), 'shojiku-root-'));
    const root = join(base, 'root');
    const outside = join(base, 'outside');
    await mkdir(root, { recursive: true });
    await mkdir(outside, { recursive: true });
    await writeFile(join(outside, 'templates.yml'), 'version: 0.1.0\n');
    await symlink(outside, join(root, 'escape'));

    const result = await makeClient({ templates: root }).generate('escape', {});

    // The check a name-shape rule cannot make: after following the filesystem,
    // is the answer still inside the root?
    expect(result.failed).toBe(true);
    expect(result.failure?.kind).toBe('template_escapes_root');
  });

  it('is structural, so a sibling directory sharing the root’s prefix cannot pass', async () => {
    const base = await mkdtemp(join(tmpdir(), 'shojiku-prefix-'));
    const root = join(base, 'root');
    await mkdir(root, { recursive: true });
    await mkdir(join(base, 'root-evil'), { recursive: true });
    await writeFile(join(base, 'root-evil', 'templates.yml'), 'version: 0.1.0\n');
    await symlink(join(base, 'root-evil'), join(root, 'sneak'));

    const result = await makeClient({ templates: root }).generate('sneak', {});

    // A string prefix compare would admit `/…/root-evil` as inside `/…/root`.
    expect(result.failure?.kind).toBe('template_escapes_root');
  });

  it('reads the optional definitions file when there is one, and copes when there is not', async () => {
    const withDefinitions = await makeClient().generate('receipt', {
      customer: { name: 'x' },
    });
    const without = await makeClient().generate('warns', {});

    expect(withDefinitions.success).toBe(true);
    expect(without.success).toBe(true);
  });

  it('refuses a definitions.yml that is there and cannot be read', async () => {
    const base = await mkdtemp(join(tmpdir(), 'shojiku-defs-'));
    const entry = join(base, 'has-bad-definitions');
    await mkdir(entry, { recursive: true });
    await writeFile(join(entry, 'templates.yml'), 'version: 0.1.0\n');
    // A DIRECTORY where the definitions file belongs: unreadable structurally,
    // which holds even in a container running as root where a chmod would not.
    await mkdir(join(entry, 'definitions.yml'), { recursive: true });

    const result = await makeClient({ templates: base }).generate('has-bad-definitions', {});

    // ABSENCE is what makes definitions optional, not unreadability: swallowing
    // this would render the document as though it declared no schema at all.
    expect(result.failure?.kind).toBe('template_unreadable');
  });

  it('refuses a template directory whose templates.yml cannot be read', async () => {
    const base = await mkdtemp(join(tmpdir(), 'shojiku-unreadable-'));
    // A DIRECTORY where the template file belongs: structurally unreadable, so
    // it holds even in a container running as root, where a chmod would not.
    await mkdir(join(base, 'broken-entry', 'templates.yml'), { recursive: true });

    const result = await makeClient({ templates: base }).generate('broken-entry', {});

    expect(result.failure?.kind).toBe('template_unreadable');
  });

  // The root is a path, so what a `..` in it means is up to the links before it.
  it('applies `..` in the root where the link before it landed', async () => {
    const base = await mkdtemp(join(tmpdir(), 'shojiku-parent-'));
    const receipt = join(base, 'releases', 'shared', 'receipt');
    await mkdir(receipt, { recursive: true });
    await mkdir(join(base, 'releases', '5'));
    await copyFile(
      join(FIXTURE_TEMPLATES, 'receipt', 'templates.yml'),
      join(receipt, 'templates.yml'),
    );
    await symlink('releases/5', join(base, 'current'));

    // Not `join`, which would remove the `..`.
    const client = makeClient({ templates: `${base}/current/../shared` });
    const result = await client.generate('receipt', { customer: { name: 'x' } });

    expect(result.failure).toBeNull();
  });

  it('resolves the ordinary case against the configured root', async () => {
    expect(makeClient().templateRoot?.path).toBe(FIXTURE_TEMPLATES);
  });
});

/**
 * The SHAPE of the root itself. Everything above constrains the NAME; what a
 * root may look like was never pinned, and the .NET SDK drifted there — its
 * canonical form kept a trailing separator while the parents it compared
 * against did not, so `templates/` could never contain anything. Node is
 * immune because `fs.realpath` drops the separator; these pin that rather than
 * leaving it to the implementation it happens to use.
 */
describe('the shape of the root', () => {
  it.each(['', '/', '//'])('accepts a trailing separator (%j)', async (suffix) => {
    const result = await makeClient({ templates: FIXTURE_TEMPLATES + suffix }).generate(
      'receipt',
      {},
    );

    expect(result.failure?.message).toBeUndefined();
    expect(result.success).toBe(true);
  });

  it.each(['', '/'])('accepts a relative root (%j)', async (suffix) => {
    // Expressed relative to the current directory rather than by changing it:
    // the process cwd is global state and moving it is a trap for every other
    // test in the run.
    const rel = relative(process.cwd(), FIXTURE_TEMPLATES);
    expect(isAbsolute(rel)).toBe(false);

    const result = await makeClient({ templates: rel + suffix }).generate('receipt', {});

    expect(result.failure?.message).toBeUndefined();
    expect(result.success).toBe(true);
  });

  it('still refuses a symlink out of a root written with a trailing separator', async () => {
    // Normalizing the root must not loosen containment.
    const base = await mkdtemp(join(tmpdir(), 'shojiku-rootshape-'));
    const root = join(base, 'root');
    const outside = join(base, 'outside');
    await mkdir(root, { recursive: true });
    await mkdir(outside, { recursive: true });
    await writeFile(join(outside, 'templates.yml'), 'version: 0.1.0\n');
    await symlink(outside, join(root, 'escape'));

    const result = await makeClient({ templates: `${root}/` }).generate('escape', {});

    expect(result.failed).toBe(true);
    expect(result.failure?.kind).toBe('template_escapes_root');
  });

  it('still refuses a sibling sharing the root’s prefix under a trailing separator', async () => {
    // A string prefix compare would accept `<root>-evil`; containment is
    // structural. Normalizing the root is what makes that mistake reachable.
    const base = await mkdtemp(join(tmpdir(), 'shojiku-rootshape-prefix-'));
    const root = join(base, 'root');
    const evil = join(base, 'root-evil', 'receipt');
    await mkdir(root, { recursive: true });
    await mkdir(evil, { recursive: true });
    await writeFile(join(evil, 'templates.yml'), 'version: 0.1.0\n');
    await symlink(evil, join(root, 'receipt'));

    const result = await makeClient({ templates: `${root}/` }).generate('receipt', {});

    expect(result.failed).toBe(true);
    expect(result.failure?.kind).toBe('template_escapes_root');
  });
});

/**
 * Where a link LANDS decides, however many links and `..` segments it takes to
 * get there. The same cases run in the .NET and Go suites.
 */
describe('links and the root', () => {
  /** A fresh directory with no link in its own path, so each case adds its own. */
  const makeBase = async () => realpath(await mkdtemp(join(tmpdir(), 'shojiku-links-')));

  /** A renderable template directory at `path`. */
  async function plant(path: string) {
    await mkdir(path, { recursive: true });
    await copyFile(
      join(FIXTURE_TEMPLATES, 'receipt', 'templates.yml'),
      join(path, 'templates.yml'),
    );
  }

  /** What generating `receipt` against `root` ends in, run from `cwd` when given. */
  async function outcome(root: string, cwd = process.cwd()) {
    // Restored before anything else runs: vitest runs this file's tests one at
    // a time in a process of their own, so nothing observes the move.
    const before = process.cwd();
    const client = makeClient({ templates: root });
    process.chdir(cwd);
    try {
      const result = await client.generate('receipt', {});
      return result.success ? 'used' : result.failure?.kind;
    } finally {
      process.chdir(before);
    }
  }

  it('refuses a link that leaves the root through another link', async () => {
    const base = await makeBase();
    const root = join(base, 'root');
    await mkdir(root);
    await plant(join(base, 'outside', 'sub'));
    await symlink(join(base, 'outside'), join(root, 'hop'));
    await symlink(join('hop', 'sub'), join(root, 'receipt'));

    expect(await outcome(root)).toBe('template_escapes_root');
  });

  it('accepts an absolute link into a root whose own parent is a link', async () => {
    const base = await makeBase();
    await plant(join(base, 'real', 'root', 'shared'));
    await symlink(join(base, 'real'), join(base, 'current'));
    await symlink(join(base, 'real', 'root', 'shared'), join(base, 'real', 'root', 'receipt'));

    expect(await outcome(join(base, 'current', 'root'))).toBe('used');
  });

  it.each(['.', './'])('accepts the working directory as the root (%j)', async (root) => {
    const base = await makeBase();
    await plant(join(base, 'receipt'));

    expect(await outcome(root, base)).toBe('used');
  });

  it('accepts an absolute link into a relative root', async () => {
    const base = await makeBase();
    await plant(join(base, 'root', 'shared'));
    await symlink(join(base, 'root', 'shared'), join(base, 'root', 'receipt'));

    expect(await outcome('root', base)).toBe('used');
  });

  it('takes a relative root from where the working directory really is', async () => {
    // `cd current && node app.js` with a root of `../shared`.
    const base = await makeBase();
    await mkdir(join(base, 'releases', '5'), { recursive: true });
    await plant(join(base, 'releases', 'shared', 'receipt'));
    await symlink(join(base, 'releases', '5'), join(base, 'current'));

    expect(await outcome('../shared', join(base, 'current'))).toBe('used');
  });

  it('accepts a directory in the root whose name only starts with `..`', async () => {
    const base = await makeBase();
    await plant(join(base, '..shared'));
    await symlink('..shared', join(base, 'receipt'));

    expect(await outcome(base)).toBe('used');
  });

  it('refuses a link to the directory above the root', async () => {
    const base = await makeBase();
    await plant(base);
    await mkdir(join(base, 'root'));
    await symlink('..', join(base, 'root', 'receipt'));

    expect(await outcome(join(base, 'root'))).toBe('template_escapes_root');
  });

  it('applies `..` where the link before it landed, inside the root', async () => {
    const base = await makeBase();
    await mkdir(join(base, 'nested', 'deep'), { recursive: true });
    await plant(join(base, 'nested', 'x'));
    await symlink(join('nested', 'deep'), join(base, 'hop'));
    await symlink('hop/../x', join(base, 'receipt'));

    expect(await outcome(base)).toBe('used');
  });

  it('applies `..` where the link before it landed, outside the root', async () => {
    const base = await makeBase();
    const root = join(base, 'root');
    await mkdir(join(base, 'outside', 'deep'), { recursive: true });
    await plant(join(base, 'outside', 'x'));
    // The decoy: what collapsing `hop/..` as text would find.
    await plant(join(root, 'x'));
    await symlink(join(base, 'outside', 'deep'), join(root, 'hop'));
    await symlink('hop/../x', join(root, 'receipt'));

    expect(await outcome(root)).toBe('template_escapes_root');
  });

  it('reports any name as not found when the root is not there', async () => {
    const base = await makeBase();

    expect(await outcome(join(base, 'absent'))).toBe('template_not_found');
  });

  it('reports links that go in a circle as no template by that name', async () => {
    const base = await makeBase();
    await symlink('loop', join(base, 'receipt'));
    await symlink('receipt', join(base, 'loop'));

    expect(await outcome(base)).toBe('template_not_found');
  });

  /** A template in `base/root` whose `templates.yml` is a link to `target`. */
  async function linked(base: string, target: string) {
    await plant(join(base, 'root', 'receipt'));
    await unlink(join(base, 'root', 'receipt', 'templates.yml'));
    await symlink(target, join(base, 'root', 'receipt', 'templates.yml'));
    return makeClient({ templates: join(base, 'root') });
  }

  it.each([
    ['absolutely', (base: string) => join(base, 'outside', 'templates.yml')],
    ['relatively', () => '../../outside/templates.yml'],
    ['through another link', () => '../hop/templates.yml'],
    ['to a sibling sharing its prefix', () => '../../root-evil/templates.yml'],
    ['to a directory', () => '../../outside'],
  ])('refuses a templates.yml that links out of the root %s', async (_, target) => {
    const base = await makeBase();
    await plant(join(base, 'outside'));
    await plant(join(base, 'root-evil'));
    const client = await linked(base, target(base));
    await symlink('../outside', join(base, 'root', 'hop'));
    // Out of the root too, and not what is reported: templates.yml comes first.
    await symlink('../../outside/templates.yml', join(base, 'root', 'receipt', 'definitions.yml'));

    const result = await client.generate('receipt', {});

    expect(result.diagnostics).toEqual([]);
    expect([
      result.failure?.step,
      result.failure?.kind,
      result.failure?.message,
      result.failure?.cause,
    ]).toEqual([
      'generate',
      'template_escapes_root',
      'the template resolves outside the template root',
      null,
    ]);
  });

  it.each([
    ['relative', () => '../_shared/templates.yml'],
    ['absolute', (base: string) => join(base, 'root', '_shared', 'templates.yml')],
  ])('follows a templates.yml that is a %s link inside the root', async (_, target) => {
    const base = await makeBase();
    await plant(join(base, 'root', '_shared'));
    const client = await linked(base, target(base));
    await symlink('root', join(base, 'current'));

    expect((await client.generate('receipt', {})).success).toBe(true);
    expect(await outcome(join(base, 'current'))).toBe('used');
  });

  it.each([
    ['leads nowhere', '../../outside/templates.yml'],
    ['leads to itself', 'templates.yml'],
  ])('calls a templates.yml whose link %s unreadable', async (_, target) => {
    const failure = (await (await linked(await makeBase(), target)).generate('receipt', {}))
      .failure;

    expect([failure?.step, failure?.kind, failure?.message, failure?.cause?.kind]).toEqual([
      'generate',
      'template_unreadable',
      'the template could not be read',
      'io',
    ]);
  });

  // A release switch: a link moves to an empty directory while a template is
  // being read, and the rest still comes from where the link led at first.
  it.each([
    ['the root', 'current', null],
    ['the root', 'current', 'definitions.yml'],
    ['the template', join('one', 'receipt'), 'definitions.yml'],
  ])(
    'keeps to where the link of %s led (%j, definitions file %j)',
    { timeout: 10_000 },
    async (_, moved, definitionsFile) => {
      const base = await makeBase();
      const receipt = join(base, 'one', 'first');
      await mkdir(receipt, { recursive: true });
      await mkdir(join(base, 'empty'));
      await mkdir(join(base, 'one', 'empty'));
      await symlink('first', join(base, 'one', 'receipt'));
      await copyFile(
        join(FIXTURE_TEMPLATES, 'receipt', 'definitions.yml'),
        join(receipt, 'definitions.yml'),
      );
      await symlink('one', join(base, 'current'));
      // Reading a FIFO waits for its writer, which moves the link first.
      execFileSync('mkfifo', [join(receipt, 'templates.yml')]);
      const writer = spawn('sh', [
        '-c',
        'exec 3>"$1"; ln -sfn empty "$2"; cat "$3" >&3',
        'sh',
        join(receipt, 'templates.yml'),
        join(base, moved),
        join(FIXTURE_TEMPLATES, 'receipt', 'templates.yml'),
      ]);
      try {
        const client = makeClient({ templates: join(base, 'current'), definitionsFile });
        const result = await client.generate('receipt', { customer: { name: 'x' } });

        expect(result.failure).toBeNull();
        expect(await readlink(join(base, moved))).toBe('empty');
      } finally {
        writer.kill();
      }
    },
  );
});
