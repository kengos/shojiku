// Links and the template root: where a link LANDS decides, however many links
// and `..` segments in their targets it takes to get there.
//
// Driven through the client, because what matters is which template is used or
// how the request is refused. Most of these cases run in the Go and JS suites too.

using System.Diagnostics;
using Xunit;

namespace Shojiku.Tests;

public sealed class RealPathTests : ShojikuTest, IDisposable
{
    // Temporary directories hold no link of their own on the gate image, so each
    // case adds its own.
    private readonly string scratch = Directory.CreateTempSubdirectory("shojiku-links").FullName;

    public RealPathTests(EngineFixture engine)
        : base(engine)
    {
    }

    /// <inheritdoc />
    void IDisposable.Dispose()
    {
        Directory.Delete(scratch, recursive: true);
        Dispose();
    }

    [Fact]
    public void ALinkThatLeavesTheRootThroughAnotherLinkIsRefused()
    {
        var root = MakeDirectory("root");
        Plant("outside", "sub");
        Link(At("root", "hop"), At("outside"));
        Link(At("root", "receipt"), "hop/sub");

        Assert.Equal("template_escapes_root", Outcome(root));
    }

    [Fact]
    public void AnAbsoluteLinkIntoARootWhoseParentIsALinkIsUsed()
    {
        Plant("real", "root", "shared");
        Link(At("current"), At("real"));
        Link(At("real", "root", "receipt"), At("real", "root", "shared"));

        Assert.Equal("used", Outcome(At("current", "root")));
    }

    [Fact]
    public void ARootThatIsItselfALinkIsUsed()
    {
        Plant("real", "receipt");
        Link(At("current"), At("real"));

        Assert.Equal("used", Outcome(At("current")));
    }

    [Theory]
    [InlineData(".")]
    [InlineData("./")]
    public void TheRootMayBeTheWorkingDirectory(string root)
    {
        Plant("receipt");

        Assert.Equal("used", Outcome(root, workingDirectory: scratch));
    }

    [Fact]
    public void AnAbsoluteLinkIntoARelativeRootIsUsed()
    {
        Plant("root", "shared");
        Link(At("root", "receipt"), At("root", "shared"));

        Assert.Equal("used", Outcome("root", workingDirectory: scratch));
    }

    [Fact]
    public void ADirectoryInTheRootWhoseNameStartsWithTwoDotsIsUsed()
    {
        Plant("..shared");
        Link(At("receipt"), "..shared");

        Assert.Equal("used", Outcome(scratch));
    }

    [Theory]
    [InlineData("hop/../x")]
    [InlineData("./hop//./.././x/")]
    public void ParentSegmentsInALinkApplyWhereTheLinkBeforeThemLandedInsideTheRoot(string target)
    {
        MakeDirectory("nested", "deep");
        Plant("nested", "x");
        Link(At("hop"), "nested/deep");
        Link(At("receipt"), target);

        Assert.Equal("used", Outcome(scratch));
    }

    [Fact]
    public void ParentSegmentsInALinkApplyWhereTheLinkBeforeThemLandedOutsideTheRoot()
    {
        MakeDirectory("outside", "deep");
        Plant("outside", "x");
        // The decoy: what collapsing `hop/..` as text would find.
        Plant("root", "x");
        Link(At("root", "hop"), At("outside", "deep"));
        Link(At("root", "receipt"), "hop/../x");

        Assert.Equal("template_escapes_root", Outcome(At("root")));
    }

    [Fact]
    public void ParentSegmentsInTheConfiguredRootApplyAsText()
    {
        // The decoy: where `..` leads once `current` is followed.
        MakeDirectory("releases", "5");
        MakeDirectory("releases", "shared");
        Plant("shared", "receipt");
        Link(At("current"), "releases/5");

        Assert.Equal("used", Outcome(At("current", "..", "shared")));
    }

    [Theory]
    [InlineData("absent/../shared")]
    [InlineData("file/../shared")]
    public void ParentSegmentsAfterWhatIsNotADirectoryAreNotFound(string target)
    {
        Plant("shared");
        File.WriteAllText(At("file"), string.Empty);
        Link(At("receipt"), target);

        Assert.Equal("template_not_found", Outcome(scratch));
    }

    [Fact]
    public void ParentSegmentsStopAtTheTopOfTheFilesystem()
    {
        Plant("shared");
        var climb = string.Concat(Enumerable.Repeat("../", 60));
        Link(At("receipt"), climb + At("shared")[1..]);

        Assert.Equal("used", Outcome(scratch));
    }

    [Fact]
    public void LinksThatGoInACircleAreNotFound()
    {
        Link(At("receipt"), "loop");
        Link(At("loop"), "receipt");

        Assert.Equal("template_not_found", Outcome(scratch));
    }

    [Fact]
    public void ALinkToItselfIsNotFoundAndSaysWhy()
    {
        Link(At("receipt"), "receipt");

        var failure = Engine.Client(templates: scratch).Generate("receipt").Failure!;

        Assert.Equal(
            (Step.Generate, "template_not_found", "no template by that name", "io"),
            (failure.Step, failure.Kind, failure.Message, failure.Cause!.Kind));
        Assert.StartsWith("more than 40 links ", failure.Cause.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void ALinkToNothingIsNotFound()
    {
        Link(At("receipt"), "absent");

        Assert.Equal("template_not_found", Outcome(scratch));
    }

    [Fact]
    public void ALinkToAFileOutsideTheRootIsNotFound()
    {
        // No template is a file, so where it is does not come into it.
        var root = MakeDirectory("root");
        File.WriteAllText(At("file"), string.Empty);
        Link(At("root", "receipt"), At("file"));

        Assert.Equal("template_not_found", Outcome(root));
    }

    [Theory]
    [InlineData("../../outside/templates.yml")]
    [InlineData("../../root-evil/templates.yml")]
    [InlineData("../hop/templates.yml")]
    [InlineData("../../outside")]
    [InlineData(null)]
    public void ATemplateFileThatLinksOutOfTheRootIsRefused(string? target)
    {
        Plant("outside");
        Plant("root-evil");
        MakeDirectory("root", "receipt");
        Link(At("root", "hop"), "../outside");
        Link(At("root", "receipt", "templates.yml"), target ?? At("outside", "templates.yml"));
        // Out of the root too, and not what is reported: templates.yml comes first.
        Link(At("root", "receipt", "definitions.yml"), "../../outside/templates.yml");

        var result = Engine.Client(templates: At("root")).Generate("receipt");

        Assert.Empty(result.Diagnostics);
        var failure = result.Failure!;
        Assert.Equal(
            (Step.Generate, "template_escapes_root", "the template resolves outside the template root"),
            (failure.Step, failure.Kind, failure.Message));
        Assert.Null(failure.Cause);
    }

    [Theory]
    [InlineData("../_shared/templates.yml")]
    [InlineData(null)]
    public void ATemplateFileThatLinksInsideTheRootIsUsed(string? target)
    {
        Plant("root", "_shared");
        MakeDirectory("root", "receipt");
        Link(At("root", "receipt", "templates.yml"), target ?? At("root", "_shared", "templates.yml"));
        Link(At("current"), "root");

        Assert.Equal("used", Outcome(At("root")));
        Assert.Equal("used", Outcome(At("current")));
    }

    [Theory]
    [InlineData("../../outside/templates.yml")]
    [InlineData("templates.yml")]
    public void ATemplateFileWhoseLinkLeadsNowhereIsUnreadable(string target)
    {
        MakeDirectory("root", "receipt");
        Link(At("root", "receipt", "templates.yml"), target);

        var failure = Engine.Client(templates: At("root")).Generate("receipt").Failure!;

        Assert.Equal(
            (Step.Generate, "template_unreadable", "the template could not be read", "io"),
            (failure.Step, failure.Kind, failure.Message, failure.Cause!.Kind));
    }

    // A release switch: a link moves to an empty directory while a template is
    // being read, and the rest still comes from where the link led at first.
    [Theory]
    [InlineData("current", null)]
    [InlineData("current", "definitions.yml")]
    [InlineData("one/receipt", "definitions.yml")]
    public async Task WhereALinkLedIsKeptToWhenItMovesMeanwhile(string moved, string? definitionsFile)
    {
        var receipt = MakeDirectory("one", "first");
        MakeDirectory("empty");
        MakeDirectory("one", "empty");
        Link(At("one", "receipt"), "first");
        var fixture = Path.Combine(EngineFixture.Templates, "receipt");
        File.Copy(Path.Combine(fixture, "definitions.yml"), Path.Combine(receipt, "definitions.yml"));
        Link(At("current"), "one");
        using var client = new ShojikuClient(
            templates: At("current"),
            fontDirs: [Repo.FontDir],
            localeDirs: [Repo.LocaleDir],
            library: Engine.Library,
            env: false,
            definitionsFile: definitionsFile);

        // Reading a FIFO waits for its writer, which moves the link first.
        var fifo = Path.Combine(receipt, "templates.yml");
        const string Script = "mkfifo \"$1\"; echo; exec 3>\"$1\"; ln -sfn empty \"$2\"; cat \"$3\" >&3";
        var start = new ProcessStartInfo("sh") { RedirectStandardOutput = true };
        foreach (var argument in new[] { "-c", Script, "sh", fifo, At(moved), Path.Combine(fixture, "templates.yml") })
        {
            start.ArgumentList.Add(argument);
        }

        using var writer = Process.Start(start)!;
        try
        {
            await writer.StandardOutput.ReadLineAsync();
            var result = await client
                .GenerateAsync("receipt", new { customer = new { name = "x" } })
                .WaitAsync(TimeSpan.FromSeconds(10));

            Assert.True(result.Success, result.Failure?.Message);
            Assert.Equal("empty", new DirectoryInfo(At(moved)).LinkTarget);
        }
        finally
        {
            writer.Kill();
        }
    }

    [Fact]
    public void AnEmptyRootIsNotTheWorkingDirectory()
    {
        Plant("receipt");

        Assert.Equal("template_not_found", Outcome(string.Empty, workingDirectory: scratch));
    }

    [Fact]
    public void ARootThatIsNotThereIsNotFoundWhateverTheName()
    {
        // `..` names a directory that IS there, so the root is what is missing.
        Assert.Equal("template_not_found", Outcome(At("absent"), name: ".."));
    }

    [Theory]
    [InlineData(40, "used")]
    [InlineData(41, "template_not_found")]
    public void AChainIsFollowedForFortyLinks(int links, string expected)
    {
        Plant("target");
        var previous = "target";
        for (var n = 1; n < links; n++)
        {
            Link(At($"link{n}"), previous);
            previous = $"link{n}";
        }

        Link(At("receipt"), previous);

        Assert.Equal(expected, Outcome(scratch));
    }

    [Theory]
    [InlineData(4096, "used")]
    [InlineData(4097, "template_not_found")]
    public void APathIsFollowedForFourThousandAndNinetySixSegments(int segments, string expected)
    {
        // Those of the path itself count, then those of every link's target.
        Plant("target");
        var left = segments - At("receipt").Split('/', StringSplitOptions.RemoveEmptyEntries).Length;
        Link(At("link1"), Padded("target", 2000));
        Link(At("link2"), Padded("link1", 2000));
        Link(At("receipt"), Padded("link2", left - 4000));

        Assert.Equal(expected, Outcome(scratch));
    }

    [Theory]
    [InlineData("Volume{1b2c}\\shared", true, "\\\\?\\Volume{1b2c}\\shared")]
    [InlineData("Volume{1b2c}\\shared", false, "Volume{1b2c}\\shared")]
    [InlineData("C:\\shared", true, "C:\\shared")]
    [InlineData("..\\shared", true, "..\\shared")]
    public void AVolumeMountedInAFolderIsNotReadAsARelativeTarget(string raw, bool windows, string expected)
    {
        // The gate runs on Linux, which has no such mount, so this one drives the
        // rule itself rather than the client.
        Assert.Equal(expected, RealPath.Win32Form(raw, windows));
    }

    /// <summary>What generating ends in: "used", or the kind of the refusal.</summary>
    private string Outcome(string root, string? workingDirectory = null, string name = "receipt")
    {
        // Moved only around the call and always moved back. Every suite here is in
        // one serial collection, so no other test observes it.
        var before = Environment.CurrentDirectory;
        Environment.CurrentDirectory = workingDirectory ?? before;
        try
        {
            var result = Engine.Client(templates: root).Generate(name);
            return result.Success ? "used" : result.Failure!.Kind;
        }
        finally
        {
            Environment.CurrentDirectory = before;
        }
    }

    /// <summary>The same target, written in that many segments.</summary>
    private static string Padded(string target, int segments) =>
        string.Concat(Enumerable.Repeat("./", segments - 1)) + target;

    private static void Link(string at, string target) => Directory.CreateSymbolicLink(at, target);

    private string At(params string[] segments) => Path.Combine([scratch, .. segments]);

    private string MakeDirectory(params string[] segments) => Directory.CreateDirectory(At(segments)).FullName;

    /// <summary>A renderable template directory at that path.</summary>
    private void Plant(params string[] segments) =>
        File.Copy(
            Path.Combine(EngineFixture.Templates, "receipt", "templates.yml"),
            Path.Combine(MakeDirectory(segments), "templates.yml"));
}
