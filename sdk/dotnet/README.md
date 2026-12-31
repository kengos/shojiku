# Shojiku for .NET

.NET bindings for [Shojiku](https://shojiku.kengos.jp) — a document engine that
turns a YAML template plus your data into a deterministic PDF.

## Install

```bash
dotnet add package Shojiku
```

The engine binary ships as a runtime-identifier-specific asset inside the
package, so there is no build step on the supported platforms (Linux and
macOS on x64 and arm64, Windows on x64) and no native dependency to
deploy alongside your application.

## Usage

```csharp
using Shojiku;

using var client = new ShojikuClient(templates: "App/Templates");

var result = await client.GenerateAsync("receipt_ja", new {
    customer = new { name = "Yamada Shoji K.K." },
    items = new[] { new { name = "Consulting", qty = 1, price = 120000 } },
});

if (result.Success)
    await result.Artifact!.WriteAsync("receipt.pdf");
else
    foreach (var d in result.Failure!.Diagnostics) logger.LogWarning(d.Message);
```

Signing is a separate step over the rendered document:

```csharp
var signed = await result.Artifact!.SignAsync(new LocalPem(key: "signer.key", cert: "signer.crt"));
if (signed.Success)
    await signed.Artifact!.WriteAsync("receipt-signed.pdf");
```

Nothing throws in the normal flow: every operation returns a result you
query — `Success`, the artifact, and the engine's diagnostics (an
overflowing box, an unknown field). A failure carries a trace: which
step failed, and its structured cause, so it is data you log and
inspect rather than an exception you catch.

Every operation has a blocking form beside the `…Async` one, so a console
application is not pushed through `.GetAwaiter().GetResult()`.

The template root can also come from the `SHOJIKU_TEMPLATE_ROOT`
environment variable (useful for system-wide installs); template names
are identifiers, never paths. An explicit `templates:` beats that variable;
`SHOJIKU_LIBRARY` is the deliberate exception and beats an explicit
`library:`, because where the engine lives is a deployment decision.

## The template root

Each template is a directory of the template root, named by the call:

```text
App/Templates/
  receipt_ja/
    templates.yml     (required)
    definitions.yml   (optional; you can give it another name, see below)
    assets/           (optional — bundled images resolve against it)
```

Names containing a path separator, a drive letter, a UNC prefix, a
control character, or a reserved Windows device name (`CON`, `NUL`,
`COM1`, …) are refused on **every** platform. A name that resolves
outside the root through a symlink is refused too. A refused name is a
failed result, not an exception.

`templates.yml` and the definitions file must be inside the root once their
links are followed, too. A link to another place in the root works. A link
that leads out of it is a failed result, of kind `template_escapes_root` for
`templates.yml` and `definitions_escapes_root` for the definitions file. The
root itself may be a link. If your template files are links to files kept
elsewhere, keep those files inside the root, or make the directory that
holds them the root.

On Windows and macOS, write an absolute link with the same upper and lower
case as the template root, or use a relative link: a difference in case is
taken for a link out of the root. This applies to a template's directory,
`templates.yml` and the definitions file alike.

### Naming the definitions file

If your definitions file has another name, for example because another
tool reads the same file, say so once for the whole template root:

```csharp
using var client = new ShojikuClient(
    templates: "App/Templates",
    definitionsFile: "definitions.json");
```

A default for every client is `config.DefinitionsFile = "definitions.json"`
in `Shojiku.Configuration.Configure`; the constructor argument wins.

- **Once you name a file, every template must have it.** A template
  without it is a failed result of kind `definitions_unreadable`, as is a
  file that cannot be read or is not UTF-8. To require
  `definitions.yml`, name it here.
- **Templates can share one file through a link inside the root**, such as
  `App/Templates/receipt_ja/definitions.json` →
  `../_shared/definitions.json`. On Windows, Git may check a link out as a
  small text file; set `core.symlinks` to `true` before you clone.
- The name follows the rules for template names, and a name made only of
  dots and spaces, such as `..`, is refused too. It is your application's
  setting rather than part of a request, so a bad one throws
  `UsageException` from the constructor.

## Limits

A document may be as large as the engine's
[limits](https://github.com/kengos/shojiku/blob/main/docs/engine/limits.md)
allow. `limits` sets them:

```csharp
using var client = new ShojikuClient(
    templates: "App/Templates",
    limits: new Dictionary<string, long>
    {
        ["maxPages"] = 1000,
        ["maxRequestBytes"] = 8_388_608,
    });
```

- A limit you leave out keeps its default. `client.EngineInfo()["limits"]`
  lists the `key`, the `default` and the largest value (`most`) of each; the
  ones whose `hosts` has `capi` are for this package.
- `config.Limits` in `Shojiku.Configuration.Configure` sets them for every
  client. A client's own `limits` replaces that set as a whole, and an empty
  dictionary is the defaults.
- `maxRequestBytes`, 4 MiB by default, is for the template, definitions and
  params together, as JSON text. It is reached before the limit of a source
  (16 MiB), so raise it first.
- A document over most limits is a failed result. The key, such as `maxPages`,
  is in `Args["setting"]` of a diagnostic or at the end of the failure's
  message. Three cases are different:
  - Sources over `maxRequestBytes` throw `UsageException`, also when you set
    no limits.
  - List entries over `maxListEntries` are left out of a successful document,
    with no diagnostic.
  - Images left out of the cells, or an image of the params over its limit,
    are warnings on a successful document.
- A wrong key or value throws `UsageException` at the first render. An engine
  library too old for limits throws `AbiMismatchException` there; a client
  without `limits` still works with it.
- The limits are your application's setting. **Never take a limit from a
  request or from what comes with a document.** Before you raise one, read
  [what to consider](https://github.com/kengos/shojiku/blob/main/docs/engine/limits.md#limits-a-host-can-set).

## Signing with a key this process never holds

When the private key lives in a cloud KMS, an HSM or a smartcard, use
`ExternalSigner` instead. Shojiku hands out the bytes a signature has to
cover; your code signs them wherever the key is and hands the signature
back, so the key never enters your application:

```csharp
var provider = new ExternalSigner(
    toBeSigned => kms.Sign(keyId, toBeSigned),
    Algorithm.EcdsaP256Sha256,
    cert: "signer.crt");
var signed = await artifact.SignAsync(provider);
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

.NET 10 or newer.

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
