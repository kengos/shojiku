// Links and the template root: where a link LANDS decides, however many links
// and `..` segments in their targets it takes to get there.
//
// Driven through the client, because what matters is which template is used or
// how the request is refused. Most of these cases run in the Go and JS suites too.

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
    public void ALinkToNothingIsNotFound()
    {
        Link(At("receipt"), "absent");

        Assert.Equal("template_not_found", Outcome(scratch));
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
