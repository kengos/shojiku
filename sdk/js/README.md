# Shojiku for Node.js

Node.js bindings for [Shojiku](https://shojiku.kengos.jp) — a document engine that
turns a YAML template plus your data into a deterministic PDF.

## Install

```bash
npm install shojiku
```

The engine ships as a native addon: the platform-specific binary is
pulled in through `optionalDependencies`, so there is no build step on
the supported platforms (Linux and macOS on x64 and arm64, Windows on
x64).

This package is for **Node.js**. Running the engine in a browser is a
different artifact — the WASM bindings the Designer uses (`engine/wasm`)
— and it cannot sign or verify, because those parts of the engine are
deliberately host-side only.

## Usage

```js
import { Client, LocalPem } from 'shojiku';

const client = new Client({ templates: 'app/templates' });

const result = await client.generate('receipt_ja', {
  customer: { name: 'Yamada Shoji K.K.' },
  items: [{ name: 'Consulting', qty: 1, price: 120000 }],
});

if (result.success) {
  await result.artifact.write('receipt.pdf');
} else {
  for (const d of result.failure.diagnostics) console.warn(d.message);
}
```

Signing is a separate step over the rendered document:

```js
const signed = await result.artifact.sign(
  new LocalPem({ key: 'signer.key', cert: 'signer.crt' }),
);
if (signed.success) await signed.artifact.write('receipt-signed.pdf');
```

And verification takes the trust anchors explicitly — there is no
fallback to the machine's trust store, because the engine never consults
one:

```js
const checked = await signed.artifact.verify({ anchors: 'ca.crt' });
if (!checked.success) console.warn('did not verify:', checked.failure.message);
// Read `notChecked` beside the verdict: it names what this release does
// NOT look at, and it is present whichever way the verdict went.
console.log(checked.report.notChecked);
```

Nothing throws (or rejects) in the normal flow: every operation
resolves to a result you query — `success`, the artifact, and the
engine's diagnostics (an overflowing box, an unknown field). A failure
carries a trace: which step failed, and its structured cause, so it is
data you log and inspect rather than an exception you catch. What *does*
throw is programmer misuse — a template name that is not a string, a
definitions file name no template could use, a wrong key or value in
`limits`, both forms of the same material at once, unwrapping a result you
have not checked — and an environment with no engine in it.

**Everything is async.** Rendering is CPU work, and the addon runs it on
the libuv threadpool so your event loop stays free. There are
deliberately no synchronous variants.

The template root can also come from the `SHOJIKU_TEMPLATE_ROOT`
environment variable (useful for system-wide installs); template names
are identifiers, never paths. An explicit `templates` beats the
environment; `SHOJIKU_LIBRARY` is the one lookup that resolves the other
way round, because where the engine lives is a deployment decision.
`new Client({ env: false })` disables every `SHOJIKU_*` lookup at once.

### Template layout

Each template is a directory under the root, named as you pass it to
`generate`:

```text
app/templates/
  receipt_ja/
    templates.yml     (required)
    definitions.yml   (optional; you can give it another name, see below)
    assets/           (optional — bundled images resolve against it)
```

A name is one path segment, never a path. A name with `/` or `\` in it, a
control character, a drive prefix such as `C:receipt`, or a reserved
Windows device name (`CON`, `NUL`, `COM1`…) is refused on every platform.
The resolved directory must be inside the root once its links are
followed. A refused name is a failed result, not an exception.

`templates.yml` and the definitions file must be inside the root once their
links are followed, too. A link to another place in the root works. A link
that leads out of it is a failed result, of kind `template_escapes_root` for
`templates.yml` and `definitions_escapes_root` for the definitions file. The
root itself may be a link. If your template files are links to files kept
elsewhere, keep those files inside the root, or make the directory that
holds them the root.

### Naming the definitions file

If your definitions file has another name, for example because another
tool reads the same file, say so once for the whole template root:

```js
const client = new Client({
  templates: 'app/templates',
  definitionsFile: 'definitions.json',
});
```

`configure({ definitionsFile: 'definitions.json' })` sets it for every
client built afterwards, and a client's own option beats it.

- **Once you name a file, every template must have it.** A template
  without it is a failed result of kind `definitions_unreadable`, as is a
  file that cannot be read or is not UTF-8. To require
  `definitions.yml`, name it here.
- **Templates can share one file through a link inside the root**, such as
  `app/templates/receipt_ja/definitions.json` →
  `../_shared/definitions.json`.
- The name follows the rules for template names, and a name made only of
  dots and spaces, such as `..`, is refused too. It is your application's
  setting rather than part of a request, so a bad one throws `UsageError`
  from `new Client(…)`.

### Sources you already hold

Sources your application already holds go to `generateSource` instead —
fetching them is your act, and nothing here opens a socket:

```js
const result = await client.generateSource({
  template: templateYamlYouFetched,
  params: { customer: { name: 'Yamada Shoji K.K.' } },
});
```

A deployment that signs what it renders can forbid even that, and
restrict signing material to providers named in configuration:

```js
const client = new Client({
  templates: 'app/templates',
  strict: true,
  providers: { billing: new LocalPem({ key: 'signer.key', cert: 'signer.crt' }) },
});

await client.sign(artifact, 'billing'); // by NAME; a provider object is refused
```

Verification is never restricted by `strict` — checking an archived
document you did not produce is precisely what a locked-down deployment
needs to do.

## Limits

A document may be as large as the engine's
[limits](https://github.com/kengos/shojiku/blob/main/docs/engine/limits.md)
allow. `limits` sets them:

```js
const client = new Client({
  templates: 'app/templates',
  limits: { maxPages: 1000, maxRequestBytes: 8_388_608 },
});
```

- A limit you leave out keeps its default.
  `(await client.engineInfo()).limits` lists the `key`, the `default` and the
  largest value (`most`) of each; the ones whose `hosts` has `capi` are for
  this package.
- `configure({ limits: … })` sets them for every client. A client's own
  `limits` replaces that set as a whole, and `limits: {}` is the defaults.
- `maxRequestBytes`, 4 MiB by default, is for the template, definitions and
  params together, as JSON text. It is reached before the limit of a source
  (16 MiB), so raise it first.
- A document over most limits is a failed result. The key, such as `maxPages`,
  is in `args.setting` of a diagnostic or at the end of the failure's message.
  Three cases are different:
  - Sources over `maxRequestBytes` reject with a `UsageError`, also when you
    set no limits.
  - List entries over `maxListEntries` are left out of a successful document,
    with no diagnostic.
  - Images left out of the cells, or an image of the params over its limit,
    are warnings on a successful document.
- A wrong key or value rejects the first render with a `UsageError`; a
  `limits` that is not a plain object, or that JSON cannot hold, throws it
  from `new Client`. An engine addon too old for limits rejects the first
  render with an `AbiMismatchError`; a client without `limits` still works
  with it.
- The limits are your application's setting. **Never take a limit from a
  request or from what comes with a document.** Before you raise one, read
  [what to consider](https://github.com/kengos/shojiku/blob/main/docs/engine/limits.md#limits-a-host-can-set).

## Signing with a key this process never holds

When the private key lives in a cloud KMS, an HSM or a smartcard, use
`ExternalSigner` instead. Shojiku hands out the bytes a signature has to
cover; your code signs them wherever the key is and hands the signature
back, so the key never enters your application:

```ts
const provider = new ExternalSigner({
  cert: 'signer.crt',
  algorithm: 'ecdsa-p256-sha256',
  sign: async (toBeSigned) => Buffer.from((await kms.sign(toBeSigned)).signature),
});
const signed = await artifact.sign(provider);
```

The call site does not change — which provider you pass is the only
difference, and a provider registered by name works the same way under a
strict client. This package ships no cloud client of its own: the
callback is whichever client your application already uses.

Two details worth getting right. The bytes you are handed are the CMS
**signed attributes**, not the document's digest — a service that signs a
digest must hash *these* bytes with SHA-256 itself. And the signature is
that operation's raw output: PKCS#1 v1.5 bytes for `rsa-pkcs1-sha256`, an
ASN.1 DER sequence for `ecdsa-p256-sha256`, which is what AWS KMS and
Google Cloud KMS both return unchanged.

A failure inside your own code is *not* swallowed into a failed result:
an outage at your key service is not a fact about the document.

## Requirements

Node.js 22 or newer. The package is ESM-only.

## Documentation

- [Template reference](https://github.com/kengos/shojiku/blob/main/docs/engine/README.md) —
  how to write the YAML the engine renders
- [SDK policy](https://github.com/kengos/shojiku/blob/main/docs/agents/sdk.md) —
  the lifecycle contract every Shojiku SDK implements

## License

Licensed under any of
[Apache-2.0](https://github.com/kengos/shojiku/blob/main/LICENSE-APACHE),
[MIT](https://github.com/kengos/shojiku/blob/main/LICENSE-MIT), or
[BSD-3-Clause](https://github.com/kengos/shojiku/blob/main/LICENSE-BSD),
at your option.
