// The `limits` setting, driven from the client: how large a document may be.
//
// The engine checks the keys and the values, so what is asserted here is what
// reaches it, and what an application sees when it says no.

using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Text;
using Xunit;

namespace Shojiku.Tests;

public sealed class LimitsTests(EngineFixture engine) : ShojikuTest(engine)
{
    [Fact]
    public void ALoweredLimitRefusesADocumentAndIsNamed()
    {
        var result = Render(2, MaxPages(1));

        Assert.True(result.Failed);
        Assert.Equal("document", result.Failure!.Kind);
        var overflow = Assert.Single(result.Diagnostics, each => each.Code == "page_overflow");
        Assert.Equal(1, overflow.Args["max"].GetDouble());
        Assert.Equal("maxPages", overflow.Args["setting"].GetString());
    }

    [Fact]
    public void ARaisedLimitTakesADocumentOverTheDefault()
    {
        Assert.Contains(Render(501).Diagnostics, each => each.Code == "page_overflow");
        Assert.Equal(501, Render(501, MaxPages(501)).Unwrap().PageCount);
    }

    [Fact]
    public void ASourceThatIsNotReadNamesTheLimitAtTheEndOfTheMessage()
    {
        var result = Render(2, Limit("maxTemplateBytes", 100));

        Assert.Equal("parse", result.Failure!.Kind);
        Assert.Equal(
            $"template is over a limit: the input is {Pages(2).Length} bytes, "
            + "over the 100-byte input cap (`maxTemplateBytes`)",
            result.Failure.Message);
    }

    [Fact]
    public void ATemplateOfTheTemplateRootIsLimitedToo()
    {
        var result = Engine.Client(limits: Limit("maxTemplateBytes", 100)).Generate("receipt");

        Assert.EndsWith("(`maxTemplateBytes`)", result.Failure!.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void TheRequestThatCarriesTheSourcesIsLimited()
    {
        var error = Assert.Throws<UsageException>(() => Render(2, Limit("maxRequestBytes", 100)));

        Assert.StartsWith("the engine refused the call (status 4): ", error.Message, StringComparison.Ordinal);
        Assert.EndsWith("100-byte cap (`maxRequestBytes`)\",\"step\":\"call\"}", error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void ARaisedLimitTakesARequestOverTheDefault()
    {
        var parameters = "{}" + new string(' ', 4 * 1024 * 1024);

        var error = Assert.Throws<UsageException>(() => Render(2, parameters: parameters));
        Assert.Contains("(`maxRequestBytes`)", error.Message, StringComparison.Ordinal);
        Assert.True(Render(2, Limit("maxRequestBytes", 8_388_608), parameters: parameters).Success);
    }

    [Fact]
    public void LimitsThatSetNothingChangeNoByte()
    {
        var plain = Render(2).Unwrap().Bytes;

        Assert.Equal(plain, Render(2, new Dictionary<string, long>()).Unwrap().Bytes);
        Assert.Equal(plain, Render(2, MaxPages(2)).Unwrap().Bytes);
    }

    // The type of the setting leaves no other mistake: a value is a whole
    // number, and a dictionary has a key once.
    [Theory]
    [InlineData("maxPagez", 1, "unknown limit `maxPagez`")]
    [InlineData("max_pages", 1, "unknown limit `max_pages`")]
    [InlineData("maxPages", 0, "the limit `maxPages` is 0; it must be from 1 to 4294967294")]
    [InlineData("maxPages", -1, "the limit `maxPages` must be a whole number")]
    public void AMistakeThrowsTheEnginesOwnWords(string key, long value, string message)
    {
        var error = Assert.Throws<UsageException>(() => Render(2, Limit(key, value)));

        Assert.Equal(
            "the engine refused the call (status 3): "
            + $"{{\"kind\":\"invalid_limit\",\"message\":\"{message}\",\"step\":\"request\"}}",
            error.Message);
    }

    [Fact]
    public void AMistakeIsFoundByTheFirstRenderAndStopsNothingElse()
    {
        var wrong = Engine.Client(limits: MaxPages(0));

        Assert.True(wrong.EngineInfo().ContainsKey("limits"));
        Assert.True(wrong.Sign(Engine.Rendered(), Engine.Signer()).Success);
        Assert.Throws<UsageException>(() => wrong.Generate("receipt"));
    }

    [Fact]
    public void AClientKeepsTheLimitsItWasBuiltWith()
    {
        var limits = MaxPages(1);
        var client = Engine.Client(limits: limits);
        limits["maxPages"] = 2;

        Assert.True(client.GenerateSource(Pages(2)).Failed);
    }

    [Fact]
    public void AClientTakesTheConfiguredLimitsUnlessItHasItsOwn()
    {
        Configuration.Configure(config => config.Limits = MaxPages(1));

        Assert.True(Render(2).Failed);
        Assert.True(Render(2, MaxPages(2)).Success);

        // The whole set is replaced, so neither of these has `maxPages`.
        Assert.True(Render(2, Limit("maxListEntries", 5)).Success);
        Assert.True(Render(2, new Dictionary<string, long>()).Success);
    }

    [Fact]
    public async Task ClientsShareNoLimitsAlsoWhileAllOfThemRender()
    {
        var clients = Enumerable.Range(1, 4).Select(most => Engine.Client(limits: MaxPages(most))).ToArray();

        var made = await Task.WhenAll(
            Enumerable.Range(0, 20).Select(index => clients[index % 4].GenerateSourceAsync(Pages(3))));

        Assert.Equal(
            Enumerable.Range(0, 20).Select(index => index % 4 >= 2),
            made.Select(result => result.Success));
    }

    [Fact]
    public void AnOlderLibraryRendersAsBeforeForAClientThatSetsNone()
    {
        WithOlderLibrary(library =>
        {
            Assert.Equal(Render(2).Unwrap().Bytes, Render(2, library: library).Unwrap().Bytes);
            Assert.True(Render(2, new Dictionary<string, long>(), library).Success);
        });
    }

    [Fact]
    public void AnOlderLibraryIsRefusedWithWhatToDoAboutItForAClientThatSetsOne()
    {
        WithOlderLibrary(library =>
        {
            var error = Assert.Throws<AbiMismatchException>(() => Render(2, MaxPages(2), library));

            Assert.Equal(
                $"{library} does not advertise `capi.limits`, so it cannot take `limits`. "
                + "Use an engine library of the same version as this package, or a newer one.",
                error.Message);
        });
    }

    [Fact]
    public void TheEngineIsAskedOnceForAClientThatRendersSeveralTimes()
    {
        var client = Engine.Client(limits: MaxPages(2));
        Questions.Record(client);

        for (var render = 0; render < 3; render++)
        {
            Assert.True(client.GenerateSource(Pages(2)).Success);
        }

        Assert.Equal(1, Questions.Asked);
    }

    [Fact]
    public void TheEngineIsAskedAgainAfterARefusal()
    {
        WithOlderLibrary(library =>
        {
            var client = Engine.Client(library: library, limits: MaxPages(2));
            Questions.Record(client);

            Assert.Throws<AbiMismatchException>(() => client.GenerateSource(Pages(2)));
            Assert.Throws<AbiMismatchException>(() => client.GenerateSource(Pages(2)));

            Assert.Equal(2, Questions.Asked);
        });
    }

    private static Dictionary<string, long> Limit(string key, long value) => new() { [key] = value };

    private static Dictionary<string, long> MaxPages(long most) => Limit("maxPages", most);

    /// <summary>One item to a page: an item is 25 pt high and the flow is 30.</summary>
    private static string Pages(int count) =>
        "page: { margin: 0 }\nsections:\n  body:\n    type: flow\n"
        + "    box: { x: 0, y: 0, w: 400, h: 30 }\n    items:\n"
        + string.Concat(Enumerable.Repeat("      - { type: text, text: x, box: { h: 25 } }\n", count));

    private Result<DocumentArtifact> Render(
        int count,
        IReadOnlyDictionary<string, long>? limits = null,
        string? library = null,
        string? parameters = null) =>
        Engine.Client(library: library, limits: limits).GenerateSource(Pages(count), parameters: parameters);

    /// <summary>
    /// The real library with the capability and the function under other names of
    /// the same length: neither is found in it, as in an older one.
    /// </summary>
    private void WithOlderLibrary(Action<string> test)
    {
        // Latin-1 maps each byte to one character and back.
        var contents = File.ReadAllText(Engine.Library, Encoding.Latin1);
        foreach (var (name, other) in new[]
        {
            ("capi.limits", "capi.limitz"),
            ("shojiku_render_with\0", "shojiku_render_wixh\0"),
        })
        {
            Assert.Contains(name, contents, StringComparison.Ordinal);
            contents = contents.Replace(name, other, StringComparison.Ordinal);
        }

        var directory = Directory.CreateTempSubdirectory("shojiku-dotnet");
        try
        {
            var path = Path.Combine(directory.FullName, Path.GetFileName(Engine.Library));
            File.WriteAllBytes(path, Encoding.Latin1.GetBytes(contents));
            test(path);
        }
        finally
        {
            directory.Delete(recursive: true);
        }
    }

    /// <summary>
    /// How often one client asks what its engine can do, counted where the call
    /// crosses: the engine's function pointer is replaced by one that counts.
    /// </summary>
    private static unsafe class Questions
    {
        private static delegate* unmanaged[Cdecl]<IntPtr*, int> original;

        internal static int Asked { get; private set; }

        internal static void Record(ShojikuClient client)
        {
            ref var info = ref InfoOf(EngineOf(client));
            original = info;
            info = &Ask;
            Asked = 0;
        }

        [UnmanagedCallersOnly(CallConvs = [typeof(CallConvCdecl)])]
        private static int Ask(IntPtr* result)
        {
            Asked++;
            return original(result);
        }

        [UnsafeAccessor(UnsafeAccessorKind.Field, Name = "engine")]
        private static extern ref Shojiku.Engine EngineOf(ShojikuClient client);

        [UnsafeAccessor(UnsafeAccessorKind.Field, Name = "info")]
        private static extern ref delegate* unmanaged[Cdecl]<IntPtr*, int> InfoOf(Shojiku.Engine engine);
    }
}
