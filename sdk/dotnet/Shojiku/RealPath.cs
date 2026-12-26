// Where a path really is: every link followed, from the filesystem root down.
//
// The framework has no `realpath`. This is one: it follows the links a segment at
// a time, and applies a link target's `..` once the links before it are followed.

namespace Shojiku;

/// <summary>Where a path really is, for the paths of every platform.</summary>
internal static class RealPath
{
    /// <summary>
    /// How many links one path may go through, as Linux allows.
    /// </summary>
    /// <remarks>Links that go in a circle end here too.</remarks>
    private const int MaxLinks = 40;

    /// <summary>
    /// How many segments one path may have, those of its links' targets included.
    /// </summary>
    /// <remarks>
    /// Every segment is looked up, and forty links can hold tens of thousands. No
    /// real path nests this deep: the longest Windows allows (32,767 characters)
    /// stays under it with eight characters to a segment, separator included.
    /// </remarks>
    private const int MaxSegments = 4096;

    private static readonly char[] Separators = [Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar];

    /// <summary>Absolute, every link followed, and with NO trailing separator.</summary>
    /// <remarks>
    /// <c>..</c> in <paramref name="path"/> itself is applied as text, before any link
    /// is followed: a configured <c>current/../shared</c> is the <c>shared</c> beside
    /// <c>current</c>, wherever <c>current</c> links to.
    /// <para>
    /// Nothing at the end of the path is not an error: the segments that are not
    /// there are kept as written, and the caller checks for existence. Only
    /// <c>..</c> after one of them, in a link, is refused, as the operating system
    /// refuses it.
    /// </para>
    /// <para>
    /// The answer has the same SHAPE as the other SDKs' canonical paths, which drop a
    /// trailing separator. <c>Path.TrimEndingDirectorySeparator</c> leaves a ROOT
    /// path alone, so <c>/</c> stays <c>/</c> and <c>C:\</c> stays <c>C:\</c> instead
    /// of becoming an empty string and a drive-relative <c>C:</c>.
    /// </para>
    /// </remarks>
    /// <exception cref="IOException">
    /// The path goes through too many links or segments, or a link goes up from what is
    /// not a directory.
    /// </exception>
    internal static string Of(string path)
    {
        // The working directory a relative path starts from is walked too: Windows
        // reports it as it was entered, links included.
        var full = Path.GetFullPath(path);
        var pending = new Stack<string>();
        Push(pending, full);

        var real = PrefixOf(full);
        var links = 0;
        var segments = 0;
        while (pending.TryPop(out var segment))
        {
            if (++segments > MaxSegments)
            {
                throw new IOException($"more than {MaxSegments} segments on the way to {path}");
            }

            if (segment == "..")
            {
                // From a link's target. `real` holds no link by now, so its parent is
                // the parent, provided it is a directory at all.
                if (!Directory.Exists(real))
                {
                    throw new DirectoryNotFoundException($"no directory at {real}");
                }

                real = Path.GetDirectoryName(real) ?? real;
                continue;
            }

            // Normalized at every step: `.` goes away, and so do the dots and spaces
            // Windows drops from the end of a segment. The path compared has to be
            // the path opened.
            var next = Path.GetFullPath(Path.Join(real, segment));
            if (new DirectoryInfo(next).LinkTarget is not { } raw)
            {
                real = next;
                continue;
            }

            if (++links > MaxLinks)
            {
                throw new IOException($"more than {MaxLinks} links on the way to {path}");
            }

            // A relative target continues from the directory the link is in, which is
            // `real`; a rooted one starts over.
            var target = Win32Form(raw, OperatingSystem.IsWindows());
            real = PrefixOf(target) is { Length: > 0 } root ? Path.GetFullPath(root, real) : real;
            Push(pending, target);
        }

        return Path.TrimEndingDirectorySeparator(real);
    }

    /// <summary>
    /// A link's target as a path the framework reads the way Windows does.
    /// </summary>
    /// <remarks>
    /// A volume mounted in a folder is a link to <c>\??\Volume{…}\</c>, which
    /// <c>LinkTarget</c> returns without its prefix, so that it reads as a relative
    /// path. The platform is a parameter so the Windows half is provable anywhere.
    /// </remarks>
    internal static string Win32Form(string target, bool windows) =>
        windows && target.StartsWith("Volume{", StringComparison.OrdinalIgnoreCase) ? @"\\?\" + target : target;

    /// <summary><c>/</c>, <c>C:\</c>, <c>C:</c>, <c>\</c> or <c>\\host\share</c>; empty for a relative path.</summary>
    private static string PrefixOf(string path) => Path.GetPathRoot(path) ?? string.Empty;

    /// <summary>Put the segments after the prefix on top, the first of them uppermost.</summary>
    private static void Push(Stack<string> pending, string path)
    {
        var segments = path[PrefixOf(path).Length..].Split(Separators, StringSplitOptions.RemoveEmptyEntries);
        foreach (var segment in segments.Reverse())
        {
            pending.Push(segment);
        }
    }
}
