/**
 * The boundary: one loaded addon, and the operations it exposes.
 *
 * The thinnest module in the package on purpose. Everything that could be got
 * wrong at an FFI boundary — pointer ownership, buffer lengths, freeing the
 * result handle, the panic shield — happens in Rust, inside the addon, because
 * node's binding layer is Rust rather than a foreign-function shim. What is
 * left here is naming the operations and handing bytes to them.
 *
 * Every lifecycle call is a Promise: the addon runs the work on the libuv
 * threadpool, so a render never blocks node's event loop. That is why this
 * package's surface is async-only, and it is the recorded reason node was
 * granted an async surface at all.
 */

import { AbiMismatchError } from './errors.js';
import type { Addon, Library, Snapshot } from './library.js';

/** One opened engine, per client. */
export class Engine {
  private readonly addon: Addon;
  private readonly path: string;
  private limitsSupported = false;

  constructor(library: Library) {
    this.addon = library.addon;
    this.path = library.path;
  }

  engineInfo(): Promise<Snapshot> {
    return this.addon.engineInfo();
  }

  /**
   * `request` is the serialized envelope; this package never re-reads it.
   * `options` is what `limits.ts` wrote, null when nothing is set.
   */
  async render(request: Buffer, options: Buffer | null = null): Promise<Snapshot> {
    if (options === null) {
      return this.addon.render(request);
    }

    await this.requireLimits();
    return (this.addon as Required<Addon>).renderWith(options, request);
  }

  /**
   * The capability is what tells an older addon: the ABI revision is the same
   * with the function and without it. A yes is remembered, because an open
   * addon cannot change it; renders that ask at the same time all get it.
   */
  private async requireLimits(): Promise<void> {
    if (this.limitsSupported) {
      return;
    }

    const { capabilities } = JSON.parse((await this.engineInfo()).json);
    if (!capabilities.includes('capi.limits')) {
      throw new AbiMismatchError(
        `${this.path} does not advertise \`capi.limits\`, so it cannot take \`limits\`. ` +
          'Use an engine addon of the same version as this package, or a newer one.',
      );
    }
    this.limitsSupported = true;
  }

  sign(
    pdf: Buffer,
    key: Buffer,
    certificate: Buffer,
    passphrase: Buffer | null,
  ): Promise<Snapshot> {
    return this.addon.sign(pdf, key, certificate, passphrase);
  }

  /**
   * Reserves the signature window and reports what a signature must cover.
   *
   * The payload arrives on the snapshot's `json`, unparsed by the addon —
   * that host has no schema of its own.
   */
  signPrepare(pdf: Buffer, certificate: Buffer, algorithm: Buffer): Promise<Snapshot> {
    return this.addon.signPrepare(pdf, certificate, algorithm);
  }

  /** Writes a signature produced elsewhere into the document. */
  signComplete(
    pdf: Buffer,
    certificate: Buffer,
    algorithm: Buffer,
    signature: Buffer,
  ): Promise<Snapshot> {
    return this.addon.signComplete(pdf, certificate, algorithm, signature);
  }

  verify(pdf: Buffer, anchors: Buffer): Promise<Snapshot> {
    return this.addon.verify(pdf, anchors);
  }
}
