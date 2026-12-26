// Naming the definitions file of a template root, driven from the client: the
// file a template's definitions are read from, and what happens when it is not
// there. A name nobody set and a name somebody set differ in more than the name
// — the second makes the file REQUIRED — so both halves are here.

using System.Diagnostics;
using System.Text;
using Xunit;

namespace Shojiku.Tests;

public sealed class DefinitionsFileTests : ShojikuTest, IDisposable
{
    // The template binds `customer.rank`. Narrow does not declare it, so a render
    // that USED these definitions is refused with exactly the diagnostics below,
    // while a render that used none, or Wide, has nothing to say.
    private const string Template =
        """
        version: 0.1.0
        name: inline
        page: { size: A4, margin: 25 }
        defaults:
          locale: en-US
          style: { fontFamily: noto-sans, fontSize: 10.5 }
        sections:
          body:
            type: flow
            items:
              - id: line
                type: text
                box: { x: 0, y: 0, w: 400, h: 16 }
                text: "Billed to {customer.rank}"
        """;

    private const string Narrow =
        """{"version":"0.2.0","type":"object","properties":{"customer":{"type":"object","properties":{"name":{"type":"string","title":"名前"}}}}}""";

    private const string Wide =
        """{"version":"0.2.0","type":"object","properties":{"customer":{"type":"object","properties":{"name":{"type":"string"},"rank":{"type":"string"}}}}}""";

    private const string Separator =
        "a name is one segment, so `/` and `\\` are never part of it (which is also what makes `..` traversal impossible)";

    private const string Control = "it contains a control character";

    private const string Drive = "it is drive-relative, which Windows resolves against that drive's current directory";

    private const string Device = "it is a reserved device name on Windows";

    private const string NothingLeft = "nothing is left of it once trailing dots and spaces are removed";

    private readonly string scratch = Directory.CreateTempSubdirectory("shojiku-definitions").FullName;
    private readonly List<ShojikuClient> opened = [];

    public DefinitionsFileTests(EngineFixture engine)
        : base(engine) => Write("root/receipt/templates.yml", Template);

    private string Root => At("root");

    /// <inheritdoc />
    void IDisposable.Dispose()
    {
        foreach (var client in opened)
        {
            client.Dispose();
        }

        Directory.Delete(scratch, recursive: true);
        Dispose();
    }

    // ---- No name set --------------------------------------------------------

    [Fact]
    public void WithNoNameDefinitionsYmlIsUsed()
    {
        Write("root/receipt/definitions.yml", Narrow);

        AssertNarrowUsed(Generate(Client(Root)));
    }

    [Fact]
    public void WithNoNameATemplateMayHaveNoDefinitions() => AssertNothingUndeclared(Generate(Client(Root)));

    [Fact]
    public void WithNoNameNoOtherFileIsLookedFor()
    {
        Write("root/receipt/definitions.json", Narrow);

        AssertNothingUndeclared(Generate(Client(Root)));
    }

    [Theory]
    [InlineData("../_shared/definitions.yml")]
    [InlineData(null)]
    public void WithNoNameALinkInsideTheRootIsFollowed(string? target)
    {
        var shared = Write("root/_shared/definitions.yml", Narrow);
        Link("root/receipt/definitions.yml", target ?? shared);
        Link("current", "root");

        AssertNarrowUsed(Generate(Client(Root)));
        AssertNarrowUsed(Generate(Client(At("current"))));
    }

    [Theory]
    [InlineData("../../outside/definitions.yml")]
    [InlineData("../../root-evil/definitions.yml")]
    [InlineData("../hop/definitions.yml")]
    [InlineData("../../outside")]
    [InlineData(null)]
    public void WithNoNameALinkOutOfTheRootIsRefused(string? target)
    {
        var outside = Write("outside/definitions.yml", Narrow);
        Write("root-evil/definitions.yml", Narrow);
        Link("root/hop", "../outside");
        Link("root/receipt/definitions.yml", target ?? outside);

        AssertEscape(Generate(Client(Root)));
    }

    // The framework finds a link whatever it leads to, so there is a file here,
    // and it cannot be read.
    [Theory]
    [InlineData("nowhere.yml")]
    [InlineData("../../outside/nowhere.yml")]
    [InlineData("definitions.yml")]
    [InlineData("templates.yml/definitions.yml")]
    public void WithNoNameALinkThatLeadsNowhereIsUnreadable(string target)
    {
        Link("root/receipt/definitions.yml", target);

        AssertTemplateUnreadable(Generate(Client(Root)));
    }

    [Fact]
    public void WithNoNameADirectoryIsNoDefinitions()
    {
        Directory.CreateDirectory(At("root/receipt/definitions.yml"));

        AssertNothingUndeclared(Generate(Client(Root)));
    }

    [Fact]
    public void WithNoNameALinkToADirectoryInTheRootIsNoDefinitions()
    {
        Link("root/receipt/definitions.yml", "../receipt");

        AssertNothingUndeclared(Generate(Client(Root)));
    }

    [Fact]
    public void ANullNameIsNotSet()
    {
        Write("root/receipt/definitions.yml", Narrow);

        AssertNarrowUsed(Generate(Client(Root, definitionsFile: null)));
    }

    // ---- A name set ---------------------------------------------------------

    [Fact]
    public void TheNamedFileIsUsed()
    {
        Write("root/receipt/definitions.json", Narrow);

        AssertNarrowUsed(GenerateWith("definitions.json"));
    }

    [Fact]
    public void ATemplateKeepingToWhatTheNamedFileDeclaresRenders()
    {
        Write("root/receipt/definitions.json", Wide);

        AssertNothingUndeclared(GenerateWith("definitions.json"));
    }

    [Fact]
    public void ADefinitionsYmlBesideTheNamedFileIsIgnored()
    {
        Write("root/receipt/definitions.json", Narrow);
        Write("root/receipt/definitions.yml", Wide);

        AssertNarrowUsed(GenerateWith("definitions.json"));
    }

    [Fact]
    public void AMissingNamedFileDoesNotFallBackToDefinitionsYml()
    {
        Write("root/receipt/definitions.yml", Wide);

        var result = GenerateWith("definitions.json");

        AssertUnreadable(result, "definitions.json", "no file at ");
        Assert.Equal(
            $"no file at {At("root/receipt/definitions.json")}, or no permission to reach it",
            result.Failure!.Cause!.Message);
    }

    // Naming the default is how an application says "required".
    [Fact]
    public void DefinitionsYmlIsRequiredOnceItIsNamed() =>
        AssertUnreadable(GenerateWith("definitions.yml"), "definitions.yml", "no file at ");

    [Fact]
    public void TheTemplateIsReportedFirstWhenNeitherFileCanBeRead()
    {
        File.Delete(At("root/receipt/templates.yml"));

        var failure = GenerateWith("definitions.json").Failure!;

        Assert.Equal(
            (Step.Generate, "template_unreadable", "the template could not be read"),
            (failure.Step, failure.Kind, failure.Message));
        Assert.Equal("io", failure.Cause!.Kind);
    }

    // ---- A named file that cannot be read -----------------------------------
    // The gate runs as root, which ignores permission bits, so "unreadable" is
    // made out of other things than a mode.

    [Fact]
    public void ADirectoryIsUnreadable()
    {
        Directory.CreateDirectory(At("root/receipt/definitions.json"));

        AssertUnreadable(
            GenerateWith("definitions.json"), "definitions.json", "the file is not a regular file");
    }

    [Fact]
    public void ALinkToADirectoryInTheRootIsUnreadable()
    {
        Directory.CreateDirectory(At("root/_shared"));
        Link("root/receipt/definitions.json", At("root/_shared"));

        AssertUnreadable(
            GenerateWith("definitions.json"), "definitions.json", "the file is not a regular file");
    }

    [Fact]
    public void ALinkToTheRootItselfIsUnreadable()
    {
        Link("root/receipt/definitions.json", "..");

        AssertUnreadable(
            GenerateWith("definitions.json"), "definitions.json", "the file is not a regular file");
    }

    // The gate runs as root, which may make a device.
    [Fact]
    public void ACharacterDeviceIsNotARegularFile()
    {
        var device = At("device");
        Run("mknod", device, "c", "1", "3");

        Assert.Null(RegularFile.Read(device, windows: false));
    }

    // Opening a FIFO nobody writes to blocks, so it has to be refused unopened.
    [Fact]
    public async Task AFifoIsRefusedWithoutBeingOpened()
    {
        MakeFifo(At("root/receipt/definitions.json"));

        var result = await Task.Run(() => GenerateWith("definitions.json")).WaitAsync(TimeSpan.FromSeconds(10));

        AssertUnreadable(result, "definitions.json", "the file is not a regular file");
    }

    [Fact]
    public void ASocketIsUnreadable()
    {
        using var socket = new System.Net.Sockets.Socket(
            System.Net.Sockets.AddressFamily.Unix,
            System.Net.Sockets.SocketType.Stream,
            System.Net.Sockets.ProtocolType.Unspecified);
        socket.Bind(new System.Net.Sockets.UnixDomainSocketEndPoint(At("root/receipt/d.sock")));

        AssertUnreadable(GenerateWith("d.sock"), "d.sock", "The file type of ");
    }

    [Fact]
    public void TheNameEchoedBackIsBounded() =>
        AssertUnreadable(GenerateWith(new string('x', 100)), new string('x', 80), "no file at ");

    [Theory]
    [InlineData("nowhere.json")]
    // There is nothing outside the root to have resolved to.
    [InlineData("../../outside/nowhere.json")]
    public void ADanglingLinkIsUnreadable(string target)
    {
        Link("root/receipt/definitions.json", target);

        AssertUnreadable(GenerateWith("definitions.json"), "definitions.json", "no file at ");
    }

    [Fact]
    public void ALinkThatNeverEndsIsUnreadable()
    {
        Link("root/receipt/definitions.json", "definitions.json");

        AssertUnreadable(GenerateWith("definitions.json"), "definitions.json", "more than 40 links ");
    }

    [Fact]
    public void AFileInShiftJisIsUnreadable()
    {
        // `{"title":"名前"}` with the two characters as Shift_JIS writes them.
        byte[] bytes =
            [.. "{\"title\":\""u8, 0x96, 0xBC, 0x91, 0x4F, .. "\"}"u8];
        WriteBytes("root/receipt/definitions.json", bytes);

        AssertUnreadable(
            GenerateWith("definitions.json"), "definitions.json", "the file is not valid UTF-8");
    }

    [Fact]
    public void AFileInUtf16WithAByteOrderMarkIsUnreadable()
    {
        byte[] bytes = [.. Encoding.Unicode.GetPreamble(), .. Encoding.Unicode.GetBytes(Narrow)];
        WriteBytes("root/receipt/definitions.json", bytes);

        AssertUnreadable(
            GenerateWith("definitions.json"), "definitions.json", "the file is not valid UTF-8");
    }

    [Fact]
    public void AFileInUtf8WithAByteOrderMarkIsUsed()
    {
        byte[] bytes = [.. Encoding.UTF8.GetPreamble(), .. Encoding.UTF8.GetBytes(Narrow)];
        WriteBytes("root/receipt/definitions.json", bytes);

        AssertNarrowUsed(GenerateWith("definitions.json"));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void ARegularFileIsReadWholeAndADirectoryIsNotOne(bool windows)
    {
        // The gate runs on Linux, so the Windows half is driven directly.
        var file = WriteBytes("plain", [1, 2, 3]);
        var empty = WriteBytes("empty", []);

        Assert.Equal(new byte[] { 1, 2, 3 }, RegularFile.Read(file, windows));
        Assert.Equal(Array.Empty<byte>(), RegularFile.Read(empty, windows));
        Assert.Null(RegularFile.Read(scratch, windows));
    }

    // ---- A named file that is a link ----------------------------------------

    [Theory]
    [InlineData("../_shared/definitions.json")]
    [InlineData(null)]
    public void ALinkToAFileElsewhereInTheRootIsFollowed(string? target)
    {
        var shared = Write("root/_shared/definitions.json", Narrow);
        Link("root/receipt/definitions.json", target ?? shared);

        AssertNarrowUsed(GenerateWith("definitions.json"));
    }

    [Fact]
    public void ParentSegmentsInTheLinkApplyWhereTheLinkBeforeThemLanded()
    {
        Directory.CreateDirectory(At("root/nested/deep"));
        Write("root/nested/definitions.json", Narrow);
        Link("root/hop", At("root/nested/deep"));
        Link("root/receipt/definitions.json", "../hop/../definitions.json");

        AssertNarrowUsed(GenerateWith("definitions.json"));
    }

    [Theory]
    [InlineData("outside/definitions.json", "definitions.json")]
    [InlineData("outside/definitions.yml", "definitions.yml")]
    [InlineData("root-evil/definitions.json", "definitions.json")]
    public void ALinkOutOfTheRootIsRefused(string target, string name)
    {
        Link("root/receipt/" + name, Write(target, Narrow));

        AssertEscape(GenerateWith(name));
    }

    [Fact]
    public void ALinkToADirectoryOutOfTheRootIsRefused()
    {
        Directory.CreateDirectory(At("outside"));
        Link("root/receipt/definitions.json", At("outside"));

        AssertEscape(GenerateWith("definitions.json"));
    }

    // ---- The shape of the root ----------------------------------------------

    [Theory]
    [InlineData("root", ".")]
    [InlineData("", "root/")]
    public void ARelativeRootAdmitsALinkInsideIt(string workingDirectory, string root)
    {
        Link("root/receipt/definitions.json", Write("root/_shared/definitions.json", Narrow));

        var before = Environment.CurrentDirectory;
        Environment.CurrentDirectory = At(workingDirectory);
        try
        {
            AssertNarrowUsed(Generate(Client(root, "definitions.json")));
        }
        finally
        {
            Environment.CurrentDirectory = before;
        }
    }

    // ---- Where the name comes from ------------------------------------------

    [Fact]
    public void TheConfiguredNameIsTakenWhenTheClientIsGivenNone()
    {
        Write("root/receipt/narrow.json", Narrow);
        Configuration.Configure(config => config.DefinitionsFile = "narrow.json");

        AssertNarrowUsed(Generate(Client(Root)));
    }

    [Fact]
    public void TheClientsOwnNameBeatsTheConfiguredOne()
    {
        Write("root/receipt/narrow.json", Narrow);
        Write("root/receipt/wide.json", Wide);
        Configuration.Configure(config => config.DefinitionsFile = "narrow.json");

        AssertNothingUndeclared(GenerateWith("wide.json"));
    }

    [Fact]
    public void AStrictClientUsesTheName()
    {
        Write("root/receipt/narrow.json", Narrow);

        AssertNarrowUsed(Generate(Client(Root, "narrow.json", strict: true)));
    }

    [Fact]
    public void TheNameAppliesToARootFromTheEnvironment()
    {
        Write("root/receipt/narrow.json", Narrow);
        Environment.SetEnvironmentVariable("SHOJIKU_TEMPLATE_ROOT", Root);
        try
        {
            AssertNarrowUsed(Generate(Client(templates: null, "narrow.json", env: true)));
        }
        finally
        {
            Environment.SetEnvironmentVariable("SHOJIKU_TEMPLATE_ROOT", null);
        }
    }

    // ---- Names it refuses ---------------------------------------------------
    // The name is an application's setting rather than a request, so a bad one is
    // misuse, raised where the client is built: before the engine is opened, and
    // whether or not a template root is configured.

    [Theory]
    [InlineData("/etc/passwd", "/etc/passwd", Separator)]
    [InlineData("C:\\Windows\\system32", "C:\\Windows\\system32", Separator)]
    [InlineData("C:receipt", "C:receipt", Drive)]
    [InlineData("\\\\host\\share", "\\\\host\\share", Separator)]
    [InlineData("../definitions.yml", "../definitions.yml", Separator)]
    [InlineData("receipt/../../etc", "receipt/../../etc", Separator)]
    [InlineData("business/receipt", "business/receipt", Separator)]
    [InlineData("business\\receipt", "business\\receipt", Separator)]
    [InlineData("rec\0eipt", "receipt", Control)]
    [InlineData("receipt\nextra", "receiptextra", Control)]
    [InlineData("rec\u007feipt", "receipt", Control)]
    // Nothing is left of this one either; the control character is said first.
    [InlineData("..\n", "..", Control)]
    [InlineData("CON", "CON", Device)]
    [InlineData("nul", "nul", Device)]
    [InlineData("PRN.yml", "PRN.yml", Device)]
    [InlineData("COM1", "COM1", Device)]
    [InlineData("LPT9", "LPT9", Device)]
    [InlineData("CON.", "CON.", Device)]
    [InlineData("CON ", "CON ", Device)]
    [InlineData(".", ".", NothingLeft)]
    [InlineData("..", "..", NothingLeft)]
    [InlineData("...", "...", NothingLeft)]
    [InlineData(". . ", ". . ", NothingLeft)]
    [InlineData(".\u3000", ".\u3000", NothingLeft)]
    public void AnUnusableNameIsMisuse(string name, string echoed, string reason)
    {
        var error = Assert.Throws<UsageException>(() => Refused(name));

        Assert.Equal($"`{echoed}` is not a definitions file name: {reason}", error.Message);
    }

    [Fact]
    public void ARefusedNameIsBounded()
    {
        var error = Assert.Throws<UsageException>(() => Refused(new string('x', 200) + "/"));

        Assert.Equal($"`{new string('x', 80)}` is not a definitions file name: {Separator}", error.Message);
    }

    // One list of blanks for every SDK, rather than each language's own.
    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData(" \t\n\v\f\r")]
    [InlineData("\u3000\u3000")]
    public void ABlankNameIsEmpty(string name)
    {
        var error = Assert.Throws<UsageException>(() => Refused(name));

        Assert.Equal("a definitions file name must not be empty", error.Message);
    }

    // U+00A0 is not in the list, though the framework counts it as white space.
    [Fact]
    public void ANameOfOnlyANoBreakSpaceIsNotBlank() =>
        AssertUnreadable(GenerateWith("\u00a0"), "\u00a0", "no file at ");

    [Fact]
    public void AConfiguredNameIsRefusedWhenAClientIsBuiltNotWhenItIsSet()
    {
        Configuration.Configure(config => config.DefinitionsFile = "..");

        var error = Assert.Throws<UsageException>(() => Refused(null));

        Assert.Equal($"`..` is not a definitions file name: {NothingLeft}", error.Message);
    }

    // The control for the refusals above: with a usable name, the same client gets
    // as far as looking for the engine.
    [Fact]
    public void AUsableNameGetsAsFarAsTheEngine() =>
        Assert.Throws<LibraryNotFoundException>(() => Refused("definitions.json"));

    // What the rules above must not catch: dots and spaces are refused only when
    // nothing else is there.
    [Theory]
    [InlineData(".definitions")]
    [InlineData("..definitions.json")]
    [InlineData("my definitions.json")]
    [InlineData("定義.json")]
    public void ANameWithMoreThanDotsAndSpacesIsAccepted(string name)
    {
        Write("root/receipt/" + name, Narrow);

        AssertNarrowUsed(GenerateWith(name));
    }

    private static void Refused(string? name)
    {
        using var client = new ShojikuClient(library: "/nonexistent", env: false, definitionsFile: name);
    }

    private static Result<DocumentArtifact> Generate(ShojikuClient client) =>
        client.Generate("receipt", new { customer = new { name = "Yamada Shoji K.K.", rank = "gold" } });

    private static void AssertNarrowUsed(Result<DocumentArtifact> result)
    {
        Assert.True(result.Failed);
        Assert.Equal("document", result.Failure!.Kind);
        Assert.Equal(
            [("params_unknown_key", null, "warning"), ("unknown_data_key", "sections.body.items[0]", "error")],
            result.Diagnostics.Select(d => (d.Code, d.Path, d.Severity)));
    }

    private static void AssertNothingUndeclared(Result<DocumentArtifact> result)
    {
        Assert.True(result.Success, result.Failure?.ToString());
        Assert.Empty(result.Diagnostics);
    }

    // The cause's text is this SDK's own, so only how it starts is pinned.
    private static void AssertUnreadable(Result<DocumentArtifact> result, string name, string reason)
    {
        Assert.True(result.Failed);
        Assert.Empty(result.Diagnostics);
        var failure = result.Failure!;
        Assert.Equal(
            (Step.Generate, "definitions_unreadable", $"the definitions file `{name}` could not be read"),
            (failure.Step, failure.Kind, failure.Message));
        var cause = failure.Cause!;
        Assert.Equal((Step.Generate, "io"), (cause.Step, cause.Kind));
        Assert.StartsWith(reason, cause.Message, StringComparison.Ordinal);
        Assert.Null(cause.Cause);
    }

    private static void AssertTemplateUnreadable(Result<DocumentArtifact> result)
    {
        Assert.True(result.Failed);
        Assert.Empty(result.Diagnostics);
        var failure = result.Failure!;
        Assert.Equal(
            (Step.Generate, "template_unreadable", "the template could not be read"),
            (failure.Step, failure.Kind, failure.Message));
        Assert.Equal((Step.Generate, "io"), (failure.Cause!.Step, failure.Cause.Kind));
    }

    private static void AssertEscape(Result<DocumentArtifact> result)
    {
        Assert.True(result.Failed);
        Assert.Empty(result.Diagnostics);
        var failure = result.Failure!;
        Assert.Equal(
            (Step.Generate, "definitions_escapes_root", "the definitions file resolves outside the template root"),
            (failure.Step, failure.Kind, failure.Message));
        Assert.Null(failure.Cause);
    }

    private static void MakeFifo(string path) => Run("mkfifo", path);

    private static void Run(string command, params string[] arguments)
    {
        using var process = Process.Start(command, arguments);
        process.WaitForExit();
        Assert.Equal(0, process.ExitCode);
    }

    private Result<DocumentArtifact> GenerateWith(string definitionsFile) =>
        Generate(Client(Root, definitionsFile));

    private ShojikuClient Client(
        string? templates,
        string? definitionsFile = null,
        bool? strict = null,
        bool env = false)
    {
        var client = new ShojikuClient(
            templates: templates,
            fontDirs: [Repo.FontDir],
            localeDirs: [Repo.LocaleDir],
            library: Engine.Library,
            strict: strict,
            env: env,
            definitionsFile: definitionsFile);
        opened.Add(client);
        return client;
    }

    private string At(string path) => path.Length == 0 ? scratch : Path.Combine(scratch, path);

    private string Write(string path, string content) => WriteBytes(path, Encoding.UTF8.GetBytes(content));

    private string WriteBytes(string path, byte[] content)
    {
        var file = At(path);
        Directory.CreateDirectory(Path.GetDirectoryName(file)!);
        File.WriteAllBytes(file, content);
        return file;
    }

    private void Link(string path, string target) => File.CreateSymbolicLink(At(path), target);
}
