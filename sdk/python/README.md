# Shojiku for Python

Python bindings for [Shojiku](https://shojiku.kengos.jp) — a document engine that
turns a YAML template plus your data into a deterministic PDF, then signs
and verifies the result.

## Install

```bash
pip install shojiku
```

Wheels carry a prebuilt engine binary, so there is no build step on the
supported platforms (Linux and macOS on x86-64 and arm64, Windows on
x86-64). The binding itself is `ctypes` from the standard library, so the
package has **no runtime dependencies at all** and works on every
supported interpreter without compiling anything.

## Usage

```python
import shojiku

client = shojiku.Client(templates="app/templates")

result = client.generate("receipt", {"customer": {"name": "Yamada Shoji K.K."}})

if result.success:
    result.artifact.write("receipt.pdf")
else:
    for diagnostic in result.failure.diagnostics:
        print(diagnostic)
```

`params` may be a dict, or a string you already hold — the engine parses
JSON or YAML, and a string is passed through verbatim:

```python
client.generate("receipt", "customer:\n  name: Yamada Shoji K.K.\n")
```

To render one template in several locales, pass `lang` per call. It beats
the client's own locale for that call only:

```python
client.generate("receipt", params, lang="ja-JP")
```

### Sources you already hold

When a template does not live in a directory this package can see —
fetched from object storage, read out of a database, written inline —
hand the sources over directly:

```python
result = client.generate_source(
    template=template_yaml,        # source TEXT, never a path
    definitions=definitions_yaml,  # optional
    assets_dir="/srv/assets",      # optional; without it bundled images are off
    params={"customer": {"name": "Yamada Shoji K.K."}},
)
```

Fetching them stays your application's act — nothing here opens a socket.
The `template` argument is source text, so a path-shaped value is a
template that fails to parse: this entrance never reads a file, because an
SDK that "helpfully" opened it would make every containment rule below
bypassable by spelling the same thing differently.

**Root containment does not apply to caller-supplied bytes** — there is no
root to be contained by. A deployment that wants to forbid this entrance
entirely declares [`strict`](#locking-down-where-signable-input-comes-from).

To re-enter a document you archived earlier, so it can be verified or
signed again:

```python
artifact = client.artifact(pdf_bytes)
artifact.verify(anchors="ca.pem")
```

### Results, not exceptions

No lifecycle operation raises in the normal flow. A template that will not
render, a key that will not sign, a signature that does not verify are all
*data* you query:

```python
result = client.generate("receipt", params)

result.success          # bool
result.failed           # bool
result.artifact         # the DocumentArtifact, or None
result.diagnostics      # what the engine noticed — on SUCCESS too
result.errors           # the diagnostics that are errors
result.warnings         # the ones that are warnings
result.failure          # the trace, on failure
```

Diagnostics ride on a success as well: a render that worked can still have
warned about an overflowing box, and a caller that only looks at failures
never sees them. Each one carries the engine's stable `code` and its typed
`args` untranslated, so you can render your own message from them.

A failure is a value, not a control-flow event:

```python
failure = result.failure
failure.step          # "generate" | "sign" | "verify" — this SDK's own step
failure.kind          # a stable machine-readable class
failure.message
failure.diagnostics
failure.causes        # this failure and everything under it, outermost first
```

For a script that would rather have a traceback than a branch, `unwrap()`
raises instead of returning:

```python
artifact = client.generate("receipt", params).unwrap()
```

Calling it on a failed result is programmer misuse — a caller who has not
checked `success` is asserting the operation worked.

What *does* raise is programmer misuse (`shojiku.UsageError`) and an
environment with no engine in it (`shojiku.LibraryNotFoundError`).

## Templates

A template name is an **identifier, never a path**. Names resolve against
the configured template root, laid out as `<root>/<name>/templates.yml`
plus an optional `definitions.yml` and `assets/` directory — the same
shape as this repository's `examples/*/`. The definitions file can have
another name; see below.

Rejection rules are the union across platforms, not the host's: absolute
paths, `..` traversal, both separators, drive-relative names like
`C:receipt`, UNC paths, control characters and reserved DOS device names
(`CON`, `NUL`, `COM1`…) are refused on **every** platform, so a name that
is valid on one machine is valid on all of them. The resolved directory
must still be inside the root after canonicalization, which is what stops
a symlink that a name-shape rule cannot see.

`templates.yml` and `definitions.yml` must be inside the root too, after
every link is followed. A link to another place in the root works, and so
does a root that is itself a link. A `templates.yml` that leads out of the
root is a failed result of kind `template_escapes_root`, and a
`definitions.yml` that does is `definitions_escapes_root`. If your
templates are links to files kept elsewhere, keep those files inside the
root, or make the directory that holds them the root. On macOS, write an
absolute link with the same upper and lower case as the root.

A refused name is a failed result, not an exception — a hostile name is a
fact about the request, not a bug in your program. A name that is not a
string at all *is* a bug, and raises.

### Naming the definitions file

If your definitions file has another name, for example because another
tool reads the same file, say so once for the whole template root:

```python
client = shojiku.Client(
    templates="app/templates",
    definitions_file="definitions.json",
)
```

`shojiku.configure(definitions_file="definitions.json")` sets it for every
client built afterwards, and a client's own argument beats it.

- **Once you name a file, every template must have it.** A template
  without it is a failed result of kind `definitions_unreadable`, as is a
  file that cannot be read or is not UTF-8. To require
  `definitions.yml`, name it here.
- **Templates can share one file through a link inside the root**, such as
  `app/templates/receipt/definitions.json` →
  `../_shared/definitions.json`. A link that leads out of the root is a
  failed result of kind `definitions_escapes_root`.
- The name follows the rules for template names, and a name made only of
  dots and spaces, such as `..`, is refused too. It is your application's
  setting rather than part of a request, so a bad one raises
  `shojiku.UsageError` from `Client(...)`.

## Configuration

```python
shojiku.configure(templates="app/templates", lang="ja-JP")
```

This feeds the constructor; it never adds a precedence level of its own:

    explicit argument  >  shojiku.configure  >  SHOJIKU_*

for the template root and the pack directories. The engine **library**
resolves the other way round — `SHOJIKU_LIBRARY` beats both — because
where the engine lives is a deployment decision that has to be able to win
over application code.

`env=False` disables every `SHOJIKU_*` lookup at once (the template root,
the pack directories and the library path). One flag rather than one per
variable: an application that wants a hermetic configuration wants all of
it off.

`strict` is the one setting `configure` wins outright — see below.

### Limits

A document may be as large as the engine's
[limits](https://github.com/kengos/shojiku/blob/main/docs/engine/limits.md)
allow. `limits` sets them, each key in snake case:

```python
client = shojiku.Client(
    templates="app/templates",
    limits={"max_pages": 1000, "max_request_bytes": 8_388_608},
)
```

- A limit you leave out keeps its default. `client.engine_info()["limits"]`
  lists the `key`, the `default` and the largest value (`most`) of each; the
  ones whose `hosts` has `capi` are for this package.
- `shojiku.configure(limits=…)` sets them for every client. A client's own
  `limits` replaces that set as a whole, and `limits={}` is the defaults.
- `max_request_bytes`, 4 MiB by default, is for the template, definitions and
  params together, as JSON text. It is reached before the limit of a source
  (16 MiB), so raise it first.
- A document over most limits is a failed result. The key, such as `maxPages`,
  is in `args["setting"]` of a diagnostic or at the end of the failure's
  message. Three cases are different:
  - Sources over `max_request_bytes` raise `shojiku.UsageError`, also when you
    set no limits.
  - List entries over `max_list_entries` are left out of a successful
    document, with no diagnostic.
  - Images left out of the cells, or an image of the params over its limit,
    are warnings on a successful document.
- A wrong key or value raises `shojiku.UsageError` at the first render; a
  `limits` that is not a mapping, or that JSON cannot hold, raises it when the
  client is built. An engine library too old for limits raises
  `shojiku.AbiMismatchError` at the first render; a client without `limits`
  still works with it.
- The limits are your application's setting. **Never take a limit from a
  request or from what comes with a document.** Before you raise one, read
  [what to consider](https://github.com/kengos/shojiku/blob/main/docs/engine/limits.md#limits-a-host-can-set).

### Locking down where signable input comes from

Once this SDK signs what it renders, template input is a security
boundary: whoever controls the bytes controls what gets signed. A strict
client narrows where signable input may come from.

```python
shojiku.configure(
    strict=True,
    providers={"invoice": shojiku.LocalPem(key="signer.key", cert="signer.crt")},
)

client.sign(artifact, "invoice")   # by NAME, not by object
```

A strict client refuses `generate_source`; signs only a document it
rendered from the template root (an artifact carries its `origin`, and
signing inherits it, so appending a revision cannot launder provenance);
and takes signing material only as the name of a provider registered in
configuration, so a key path never appears in request-handling code.

**Verification is never restricted.** Verifying bytes of unknown
provenance is the point of verify, and a locked-down deployment is
precisely the one that must check an archived document it did not produce.

A refusal raises `UsageError` rather than returning a failed result:
strict disables an *entrance*, so calling it is the program contradicting
its own deployment — not a fact about a document — and a failed result is
something an `if result.success:` check can swallow.

## Signing and verification

```python
provider = shojiku.LocalPem(key="signer.key", cert="signer.crt")
signed = artifact.sign(provider)

report = signed.artifact.verify(anchors="ca.pem").report
report.valid
report.signature, report.coverage, report.certificate_validity, report.trust_chain
report.not_checked        # what this release did NOT look at
```

Material is **explicit, never sniffed, in both directions**: paths go to
`key` / `cert` / `anchors`, bytes go to `key_pem` / `cert_pem` /
`anchors_pem`, and passing both forms of the same thing raises rather than
silently preferring one. A provider redacts itself when printed, because
the default `repr` would dump the private key and passphrase into consoles
and exception reporters.

Anchors are required — there is no fallback to the machine's trust store,
because the engine never consults one and a default would answer a
different question than you asked.

**Verification fails closed.** A signature that does not verify is a
*failed* result, so a caller who checks only `success` is never told a
forgery is fine. The report rides that failed result anyway, because
`not_checked` must reach you either way. A document that cannot be
evaluated at all — no signature, unreadable container — has no report,
which is a different fact from an empty one.

### Logging

Optional, silent by default, and host-side only. Any object with a
`debug` method is accepted, so this package grows no logging dependency:

```python
import logging

client = shojiku.Client(templates="app/templates", logger=logging.getLogger("shojiku"))
```

It reports what the *binding* did — which library it loaded and which
lookup position won, the ABI revision, which lifecycle step ran, how long
it took, whether it worked. **Never** params, document bytes, key
material, a passphrase, or the engine's diagnostics: a log line is the
easiest way for a secret to leave a process, and the diagnostics belong to
the result you already hold.

### Threads

Every operation may be called from several threads at once, and
concurrent calls produce identical bytes for identical input. This binding
loads the engine with `ctypes.CDLL`, which **releases the GIL** around
each foreign call, so a long render does not block the rest of your
process.

## Signing with a key this process never holds

When the private key lives in a cloud KMS, an HSM or a smartcard, use
`ExternalSigner` instead. Shojiku hands out the bytes a signature has to
cover; your code signs them wherever the key is and hands the signature
back, so the key never enters your application:

```python
provider = shojiku.ExternalSigner(
    lambda to_be_signed: kms.sign(
        KeyId=os.environ["KEY_ID"],
        Message=to_be_signed,
        MessageType="RAW",
        SigningAlgorithm="ECDSA_SHA_256",
    )["Signature"],
    cert="signer.crt",
    algorithm=shojiku.Algorithm.ECDSA_P256_SHA256,
)
signed = client.sign(artifact, provider)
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

## Development

Nobody needs Python installed to work on this package — the gates run in a
container, like every other gate in this repository:

```bash
make sdk:python:verify
```

`sdk:python:test` and `sdk:python:lint` are the faster slices. The engine
library is injected already compiled; `make engine:capi-lib` builds it.

## Requirements

Python 3.11 or newer.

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
