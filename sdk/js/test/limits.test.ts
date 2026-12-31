/**
 * The `limits` setting, driven from the client: how large a document may be.
 *
 * The engine checks the keys and the values, so what is asserted here is what
 * reaches it, and what an application sees when it says no.
 */

import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import { Env } from '../src/env.js';
import {
  AbiMismatchError,
  type ClientOptions,
  configure,
  resetConfiguration,
  UsageError,
} from '../src/index.js';
import { Library } from '../src/library.js';
import { Log } from '../src/log.js';
import { enginePath, makeClient, rendered, signer } from './support/fixtures.js';

afterEach(resetConfiguration);

/** One item to a page: an item is 25 pt high and the flow is 30. */
function pages(count: number): string {
  return (
    'page: { margin: 0 }\nsections:\n  body:\n    type: flow\n' +
    '    box: { x: 0, y: 0, w: 400, h: 30 }\n    items:\n' +
    '      - { type: text, text: x, box: { h: 25 } }\n'.repeat(count)
  );
}

function render(settings: ClientOptions = {}, count = 2, params: unknown = {}) {
  return makeClient(settings).generateSource({ template: pages(count), params });
}

/** What JavaScript can pass where TypeScript would not. */
function untyped(limits: unknown): ClientOptions {
  return { limits } as ClientOptions;
}

function invalidLimit(message: string): UsageError {
  const error = JSON.stringify({ kind: 'invalid_limit', message, step: 'request' });
  return new UsageError(`the engine refused the call (status 3): ${error}`);
}

describe('a document and its limit', () => {
  it('refuses a document over a lowered limit, and names the limit', async () => {
    const result = await render({ limits: { maxPages: 1 } });

    expect(result.failed).toBe(true);
    expect(result.failure?.kind).toBe('document');
    const overflow = result.diagnostics.find((each) => each.code === 'page_overflow');
    expect(overflow?.args).toMatchObject({ max: 1, setting: 'maxPages' });
  });

  it('takes a document over the default once the limit is raised', async () => {
    const refused = await render({}, 501);
    expect(refused.diagnostics.map((each) => each.code)).toContain('page_overflow');

    const made = await render({ limits: { maxPages: 501 } }, 501);
    expect(made.unwrap().pageCount).toBe(501);
  });

  it('names the limit at the end of the message for a source that is not read', async () => {
    const result = await render({ limits: { maxTemplateBytes: 100 } });

    expect(result.failure?.kind).toBe('parse');
    expect(result.failure?.message).toBe(
      `template is over a limit: the input is ${pages(2).length} bytes, ` +
        'over the 100-byte input cap (`maxTemplateBytes`)',
    );
  });

  it('limits a template of the template root too', async () => {
    const result = await makeClient({ limits: { maxTemplateBytes: 100 } }).generate('receipt');

    expect(result.failure?.message).toMatch(/\(`maxTemplateBytes`\)$/);
  });

  it('limits the request that carries the sources', async () => {
    await expect(render({ limits: { maxRequestBytes: 100 } })).rejects.toThrow(
      /^the engine refused the call \(status 4\): .*100-byte cap \(`maxRequestBytes`\)","step":"call"\}$/,
    );
  });

  it('takes a request over the default once the limit is raised', async () => {
    const params = `{}${' '.repeat(4 * 1024 * 1024)}`;

    await expect(render({}, 2, params)).rejects.toThrow('(`maxRequestBytes`)');
    const made = await render({ limits: { maxRequestBytes: 8_388_608 } }, 2, params);
    expect(made.success).toBe(true);
  });
});

describe('limits that set nothing', () => {
  it.each([{}, null, undefined, { maxPages: 2 }])('change no byte: %j', async (limits) => {
    const plain = (await render()).unwrap().bytes;

    expect((await render(untyped(limits))).unwrap().bytes).toEqual(plain);
  });
});

describe('a mistake in the limits', () => {
  it.each([
    [{ maxPagez: 1 }, 'unknown limit `maxPagez`'],
    [{ max_pages: 1 }, 'unknown limit `max_pages`'],
    [{ maxPages: 0 }, 'the limit `maxPages` is 0; it must be from 1 to 4294967294'],
    [{ maxPages: -1 }, 'the limit `maxPages` must be a whole number'],
    [{ maxPages: 1.5 }, 'the limit `maxPages` must be a whole number'],
    [{ maxPages: Number.NaN }, 'the limit `maxPages` must be a whole number'],
    [{ maxPages: '10' }, 'the limit `maxPages` must be a whole number'],
    [{ maxPages: true }, 'the limit `maxPages` must be a whole number'],
    [{ maxPages: null }, 'the limit `maxPages` must be a whole number'],
    [{ maxPages: undefined }, 'the limit `maxPages` must be a whole number'],
    [
      { maxPages: 0, max: 1 },
      'the limit `maxPages` is 0; it must be from 1 to 4294967294; unknown limit `max`',
    ],
  ])("rejects with the engine's own words: %o", async (limits, message) => {
    await expect(render(untyped(limits))).rejects.toThrow(invalidLimit(message));
  });

  it('is found by the first render, and stops nothing else', async () => {
    const wrong = makeClient({ limits: { maxPages: 0 } });

    expect(await wrong.engineInfo()).toHaveProperty('limits');
    expect((await wrong.sign(await rendered(), signer())).success).toBe(true);
    await expect(wrong.generate('receipt')).rejects.toThrow(UsageError);
  });

  it.each([[new Map([['maxPages', 1]])], [[1]], ['maxPages'], [1]])(
    'is found when the client is built, if they are no plain object: %o',
    (limits) => {
      expect(() => makeClient(untyped(limits))).toThrow(
        new UsageError('`limits` must be a plain object, such as { maxPages: 1000 }'),
      );
    },
  );

  it('is found when the client is built, if JSON cannot hold them', () => {
    expect(() => makeClient(untyped({ maxPages: 1n }))).toThrow(
      /^`limits` could not be serialized as UTF-8 JSON: TypeError/,
    );
  });
});

describe('whose limits a client has', () => {
  it('takes an object without a prototype', async () => {
    const limits = Object.assign(Object.create(null), { maxPages: 1 });

    expect((await render({ limits })).failed).toBe(true);
  });

  it('keeps the limits it was built with', async () => {
    const limits = { maxPages: 1 };
    const client = makeClient({ limits });
    limits.maxPages = 2;

    expect((await client.generateSource({ template: pages(2) })).failed).toBe(true);
  });

  it('takes the configured limits, unless it has its own', async () => {
    configure({ limits: { maxPages: 1 } });

    expect((await render()).failed).toBe(true);
    expect((await render({ limits: { maxPages: 2 } })).success).toBe(true);
    // The whole set is replaced, so neither of these has `maxPages`.
    expect((await render({ limits: { maxListEntries: 5 } })).success).toBe(true);
    expect((await render({ limits: {} })).success).toBe(true);
  });

  it('shares them with no other client, also while all of them render', async () => {
    const clients = [1, 2, 3, 4].map((maxPages) => makeClient({ limits: { maxPages } }));

    const made = await Promise.all(
      [...clients, ...clients, ...clients].map((client) =>
        client.generateSource({ template: pages(3) }),
      ),
    );

    const once = [false, false, true, true];
    expect(made.map((result) => result.success)).toEqual([...once, ...once, ...once]);
  });
});

/** The calls that ask the addon at `path` what it can do, from here on. */
function questions(path: string) {
  // Node loads a file once, so every client over `path` has this same object.
  const { addon } = new Library(path, new Env(false, {}), new Log());
  const asked = vi.spyOn(addon, 'engineInfo');
  onTestFinished(() => asked.mockRestore());
  return asked;
}

describe('asking the engine whether it takes limits', () => {
  it('happens once for a client that renders several times', async () => {
    const asked = questions(enginePath());
    const client = makeClient({ limits: { maxPages: 2 } });

    for (let render = 0; render < 3; render++) {
      expect((await client.generateSource({ template: pages(2) })).success).toBe(true);
    }

    expect(asked).toHaveBeenCalledTimes(1);
  });
});

describe('an engine addon from before the limits', () => {
  let library: string;

  // The real addon with the capability and the function under other names of
  // the same length: neither is found in it, as in an older one.
  beforeAll(async () => {
    const directory = await mkdtemp(join(tmpdir(), 'shojiku-js-'));
    library = join(directory, 'shojiku.node');
    const contents = (await readFile(enginePath())).toString('latin1');
    expect(contents).toContain('capi.limits');
    expect(contents).toContain('renderWith');
    await writeFile(
      library,
      contents.replaceAll('capi.limits', 'capi.limitz').replaceAll('renderWith', 'renderWixh'),
      'latin1',
    );
    return () => rm(directory, { recursive: true });
  });

  it('renders as before for a client that sets none', async () => {
    const plain = (await render()).unwrap().bytes;

    expect((await render({ library })).unwrap().bytes).toEqual(plain);
    expect((await render({ library, limits: {} })).success).toBe(true);
  });

  it('is refused with what to do about it for a client that sets one', async () => {
    await expect(render({ library, limits: { maxPages: 2 } })).rejects.toThrow(
      new AbiMismatchError(
        `${library} does not advertise \`capi.limits\`, so it cannot take \`limits\`. ` +
          'Use an engine addon of the same version as this package, or a newer one.',
      ),
    );
  });

  it('is asked again after a refusal', async () => {
    const asked = questions(library);
    const client = makeClient({ library, limits: { maxPages: 2 } });

    for (let render = 0; render < 2; render++) {
      await expect(client.generateSource({ template: pages(2) })).rejects.toThrow(AbiMismatchError);
    }

    expect(asked).toHaveBeenCalledTimes(2);
  });
});
