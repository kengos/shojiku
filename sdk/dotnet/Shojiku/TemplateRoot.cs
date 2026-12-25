// Resolving a template NAME to the sources behind it.
//
// A name is an identifier, never a path. A bundle format will take this lookup
// over later, so nothing outside this class may assume a directory is how names
// resolve — callers ask for "receipt_ja" and get sources back.
//
// What a name may look like is NameRules, the same on every platform.

namespace Shojiku;

/// <summary>
/// A refused name or an unreadable template.
/// </summary>
/// <remarks>
/// Rejection is an exception INSIDE this class and a failed result outside it —
/// a hostile template name is a fact about the request, not a bug in the calling
/// program.
/// </remarks>
internal sealed class RejectedException : Exception
{
    internal RejectedException(string kind, string message, string? causeMessage = null)
        : base(message)
    {
        Kind = kind;
        CauseMessage = causeMessage;
    }

    internal string Kind { get; }

    internal string? CauseMessage { get; }
}

/// <summary>One configured root, and the only thing that turns names into sources.</summary>
internal sealed class TemplateRoot
{
    internal const string TemplateFile = "templates.yml";
    internal const string DefinitionsFile = "definitions.yml";

    private readonly string path;

    internal TemplateRoot(string path) => this.path = path;

    /// <summary>The configured root directory.</summary>
    internal string Path => path;

    /// <summary>Resolve <paramref name="name"/>, or throw <see cref="RejectedException"/> naming why it will not.</summary>
    internal Sources Resolve(string name)
    {
        Reject(name);
        var real = Contained(System.IO.Path.Combine(path, name));
        return new Sources(
            Read(System.IO.Path.Combine(real, TemplateFile)),
            Optional(System.IO.Path.Combine(real, DefinitionsFile)),
            real);
    }

    private static void Reject(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new RejectedException("template_name", "a template name must not be empty");
        }

        if (NameRules.Refusal(name) is { } explanation)
        {
            throw new RejectedException(
                "template_name",
                $"`{Text.Bounded(name)}` is not a template name: {explanation}");
        }
    }

    private static string Read(string file)
    {
        try
        {
            return File.ReadAllText(file, System.Text.Encoding.UTF8);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
        {
            throw new RejectedException("template_unreadable", "the template could not be read", error.Message);
        }
    }

    private static string? Optional(string file) => File.Exists(file) ? Read(file) : null;

    /// <summary>
    /// The check a name-shape rule cannot make.
    /// </summary>
    /// <remarks>
    /// After following whatever the filesystem has there, is the answer still
    /// inside the root? A symlink is what this exists for — it passes every rule
    /// above and still points out.
    /// <para>
    /// The existence check is explicit: <see cref="RealPath"/> does NOT fail for
    /// a path that is not there, so a missing template would resolve happily and
    /// fall through to a confusing read error. And the containment test is
    /// STRUCTURAL rather than a string prefix compare, which a sibling directory
    /// named <c>root-evil</c> would beat.
    /// </para>
    /// <para>
    /// The answer is the resolved path, and the files are opened through IT, so
    /// that the directory opened is the one checked here.
    /// </para>
    /// </remarks>
    private string Contained(string directory)
    {
        string root;
        string real;
        try
        {
            root = RealPath.Of(path);
            real = RealPath.Of(directory);
            if (!Directory.Exists(root) || !Directory.Exists(real))
            {
                throw new DirectoryNotFoundException($"no directory at {directory}");
            }
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
        {
            throw new RejectedException("template_not_found", "no template by that name", error.Message);
        }

        if (IsInside(real, root))
        {
            return real;
        }

        throw new RejectedException("template_escapes_root", "the template resolves outside the template root");
    }

    /// <summary>Whether <paramref name="real"/> is the root or lies under it. Both are resolved paths.</summary>
    private static bool IsInside(string real, string root) =>
        string.Equals(real, root, StringComparison.Ordinal) || IsUnder(real, root);

    private static bool IsUnder(string real, string root)
    {
        var parent = Directory.GetParent(real);
        while (parent is not null)
        {
            if (string.Equals(parent.FullName, root, StringComparison.Ordinal))
            {
                return true;
            }

            parent = parent.Parent;
        }

        return false;
    }
}
