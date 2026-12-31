// The `limits` setting, as the options document a render hands the engine.
//
// A calculation over the configured value. The keys and the ranges are the
// engine's: it knows which limits it has, and its message for a wrong one is
// what the application sees, at the first render.

using System.Text.Json;

namespace Shojiku;

/// <summary>Writes the options document of one client.</summary>
internal static class Limits
{
    /// <summary>The options document, or null when nothing is set.</summary>
    /// <remarks>
    /// Written once, when the client is built, so a dictionary changed afterwards
    /// changes no client.
    /// </remarks>
    internal static byte[]? Options(IReadOnlyDictionary<string, long>? configured) =>
        configured is null || configured.Count == 0
            ? null
            : JsonSerializer.SerializeToUtf8Bytes(
                new Dictionary<string, IReadOnlyDictionary<string, long>> { ["limits"] = configured });
}
