/**
 * The addon's `renderWith`: the limits of a render cross apart from the
 * request, as JSON bytes. The suite calls the addon itself; `limits.test.ts`
 * covers the setting of this package that uses it.
 */

import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Env } from '../src/env.js';
import { type Addon, Library, type Snapshot } from '../src/library.js';
import { Log } from '../src/log.js';
import { enginePath, REPO_ROOT } from './support/fixtures.js';

type WithLimits = Addon & {
  renderWith(options: Buffer, request: Buffer): Promise<Snapshot>;
};

const addon = new Library(enginePath(), new Env(false, {}), new Log()).addon as WithLimits;

/** A request for a document of two pages. */
function twoPages(extra: object = {}): Buffer {
  const item = '      - { type: text, text: x, box: { h: 25 } }\n';
  const template =
    'page: { margin: 0 }\nsections:\n  body:\n    type: flow\n' +
    `    box: { x: 0, y: 0, w: 400, h: 30 }\n    items:\n${item}${item}`;
  return json({
    template,
    params: '{}',
    fontDirs: [join(REPO_ROOT, 'packs/fonts')],
    localeDirs: [join(REPO_ROOT, 'packs/locale')],
    ...extra,
  });
}

function json(value: unknown): Buffer {
  return Buffer.from(JSON.stringify(value), 'utf8');
}

describe('renderWith', () => {
  it('renders as render does when the options set nothing in the way', async () => {
    const made = await addon.renderWith(json({ limits: { maxPages: 2 } }), twoPages());

    expect(made).toEqual(await addon.render(twoPages()));
    expect(made.json).toBe('{"pageCount":2}');
  });

  it('refuses a document over a lowered limit, and names the limit', async () => {
    const refused = await addon.renderWith(json({ limits: { maxPages: 1 } }), twoPages());

    expect([refused.status, refused.success]).toEqual([0, false]);
    expect(JSON.parse(refused.diagnostics)).toMatchObject({
      items: [{ code: 'page_overflow', args: { max: 1, setting: 'maxPages' } }],
    });
  });

  it('answers a wrong limit as a mistake of the caller', async () => {
    const refused = await addon.renderWith(json({ limits: { maxPages: 0, max: 1 } }), twoPages());

    expect(refused.status).toBe(3);
    expect(JSON.parse(refused.error)).toEqual({
      step: 'request',
      kind: 'invalid_limit',
      message: 'the limit `maxPages` is 0; it must be from 1 to 4294967294; unknown limit `max`',
    });
  });

  it('refuses limits inside the request', async () => {
    const refused = await addon.renderWith(json({}), twoPages({ limits: { maxPages: 3 } }));

    expect(refused.status).toBe(3);
    expect(JSON.parse(refused.error)).toMatchObject({ step: 'request', kind: 'invalid_request' });
  });
});
