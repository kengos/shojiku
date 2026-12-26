// Which names are one plain file-system segment on EVERY platform.
//
// A calculation and nothing else: a name goes in, and the explanation of why it
// is refused — or null — comes out. What a refusal MEANS belongs to the caller,
// and so does the check for a blank name.
//
// THE RULES ARE THE UNION ACROSS PLATFORMS, NOT THE HOST'S. Windows is a
// first-class target (it is what this SDK's market runs on), so a backslash is
// a separator, `C:name` is drive-relative, `\\host\share` is a UNC path and
// CON/NUL are reserved devices — every one of them refused on EVERY platform. A
// name that is valid on one machine is valid on all of them, which is the only
// way the same application deploys to both.

using System.Text.RegularExpressions;

namespace Shojiku;

/// <summary>The rules a name has to pass to be one segment on every platform.</summary>
internal static partial class NameRules
{
    /// <summary>
    /// Reserved DOS device names.
    /// </summary>
    /// <remarks>Windows resolves these no matter what directory you are in and no matter what extension you append.</remarks>
    private static readonly HashSet<string> Devices = BuildDevices();

    /// <summary>Why <paramref name="name"/> is refused, or null when no rule refuses it.</summary>
    internal static string? Refusal(string name)
    {
        // Each rule, and what a caller is told when it fires.
        (Func<string, bool> Fires, string Explanation)[] rules =
        [
            (IsSeparator,
                "a name is one segment, so `/` and `\\` are never part of it "
                + "(which is also what makes `..` traversal impossible)"),
            (IsControl, "it contains a control character"),
            (IsDriveRelative,
                "it is drive-relative, which Windows resolves against that drive's current directory"),
            (IsDevice, "it is a reserved device name on Windows"),
        ];

        foreach (var (fires, explanation) in rules)
        {
            if (fires(name))
            {
                return explanation;
            }
        }

        return null;
    }

    // A name is ONE segment. Refusing both separators outright subsumes
    // traversal, absolute paths and nested lookups in a single rule — the
    // simplest thing six other SDKs can mirror without drifting.
    [GeneratedRegex(@"[/\\]")]
    private static partial Regex Separators();

    [GeneratedRegex(@"\A[A-Za-z]:")]
    private static partial Regex DriveRelative();

    [GeneratedRegex(@"[.\s]+\z")]
    private static partial Regex TrailingDotsAndSpaces();

    private static HashSet<string> BuildDevices()
    {
        var devices = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "CON", "PRN", "AUX", "NUL" };
        for (var n = 1; n <= 9; n++)
        {
            devices.Add($"COM{n}");
            devices.Add($"LPT{n}");
        }

        return devices;
    }

    private static bool IsSeparator(string name) => Separators().IsMatch(name);

    private static bool IsControl(string name)
    {
        foreach (var character in name)
        {
            if (char.IsControl(character))
            {
                return true;
            }
        }

        return false;
    }

    private static bool IsDriveRelative(string name) => DriveRelative().IsMatch(name);

    /// <summary>
    /// Trailing dots and spaces are STRIPPED by Windows before it resolves a name.
    /// </summary>
    /// <remarks>
    /// So <c>CON.</c> and <c>"CON "</c> are the CON device just as <c>CON</c> is.
    /// Without that strip they slip past this rule and are refused later, by
    /// containment — still refused, but with a message about a missing template
    /// rather than about a reserved name.
    /// </remarks>
    private static bool IsDevice(string name)
    {
        var stem = TrailingDotsAndSpaces().Replace(name.Split('.')[0], string.Empty);
        return Devices.Contains(stem);
    }
}
