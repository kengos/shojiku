// Resolving a template NAME to the sources behind it.
//
// A name is an identifier, never a path. A bundle format will take this lookup
// over later, so nothing outside this class may assume a directory is how names
// resolve — callers ask for "receipt_ja" and get sources back.
//
// What a name may look like is NameRules, the same on every platform. Which file
// holds the definitions, and whether it may be missing, is DefinitionsFile.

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

    // The bytes as they are: this decoder refuses what is not UTF-8, and takes no
    // byte order mark as a reason to read another encoding.
    private static readonly System.Text.UTF8Encoding StrictUtf8 = new(false, true);

    private readonly string path;
    private readonly DefinitionsFile definitions;

    internal TemplateRoot(string path, DefinitionsFile definitions)
    {
        this.path = path;
        this.definitions = definitions;
    }

    /// <summary>The configured root directory.</summary>
    internal string Path => path;

    /// <summary>Resolve <paramref name="name"/>, or throw <see cref="RejectedException"/> naming why it will not.</summary>
    /// <remarks>
    /// The root is followed ONCE, and everything below is looked up in and compared
    /// with that answer: a root that is a link may be moved to another release
    /// meanwhile, and nothing in the old one has left it.
    /// </remarks>
    internal Sources Resolve(string name)
    {
        Reject(name);
        var root = RealRoot();
        var real = Contained(root, System.IO.Path.Combine(root, name));
        return new Sources(
            Read(root, System.IO.Path.Combine(real, TemplateFile)),
            Definitions(root, System.IO.Path.Combine(real, definitions.Name)),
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

    private static string Read(string root, string file)
    {
        try
        {
            return File.ReadAllText(TemplateInside(root, file), System.Text.Encoding.UTF8);
        }
        catch (Exception error) when (IsSystemFailure(error))
        {
            throw UnreadableTemplate(error);
        }
    }

    // When nothing was read: File.Exists is false for nothing by that name and for
    // a directory, which are no definitions. It is true for a link that leads
    // nowhere, as it is for a file that cannot be read, and those are reported.
    private static string? Optional(string root, string file)
    {
        try
        {
            return File.ReadAllText(DefinitionsInside(root, file), System.Text.Encoding.UTF8);
        }
        catch (Exception error) when (IsSystemFailure(error))
        {
            return File.Exists(file) ? throw UnreadableTemplate(error) : null;
        }
    }

    private static RejectedException UnreadableTemplate(Exception error) =>
        new("template_unreadable", "the template could not be read", error.Message);

    private string? Definitions(string root, string file) =>
        definitions.Required ? Required(root, file) : Optional(root, file);

    // A definitions file the application named. Read through the path the
    // containment check answered for, so what was checked is what is opened.
    private string Required(string root, string file)
    {
        try
        {
            var real = DefinitionsInside(root, file);
            var bytes = RegularFile.Read(real, OperatingSystem.IsWindows())
                ?? throw UnreadableDefinitions("the file is not a regular file");
            return StrictUtf8.GetString(bytes);
        }
        catch (System.Text.DecoderFallbackException)
        {
            throw UnreadableDefinitions("the file is not valid UTF-8");
        }
        catch (Exception error) when (IsSystemFailure(error))
        {
            throw UnreadableDefinitions(error.Message);
        }
    }

    private RejectedException UnreadableDefinitions(string reason) =>
        new(
            "definitions_unreadable",
            $"the definitions file `{Text.Bounded(definitions.Name)}` could not be read",
            reason);

    private string RealRoot()
    {
        try
        {
            var root = RealPath.Of(path);
            return Directory.Exists(root) ? root : throw new DirectoryNotFoundException($"no directory at {root}");
        }
        catch (Exception error) when (IsSystemFailure(error))
        {
            throw NotFound(error);
        }
    }

    /// <remarks>
    /// Whether there is a directory at all is asked first and here, so that a
    /// link to a file is no template wherever it leads.
    /// </remarks>
    private static string Contained(string root, string directory)
    {
        try
        {
            return Directory.Exists(RealPath.Of(directory))
                ? TemplateInside(root, directory)
                : throw new DirectoryNotFoundException($"no directory at {directory}");
        }
        catch (Exception error) when (IsSystemFailure(error))
        {
            throw NotFound(error);
        }
    }

    private static RejectedException NotFound(Exception error) =>
        new("template_not_found", "no template by that name", error.Message);

    private static string TemplateInside(string root, string file) =>
        Inside(root, file, "template_escapes_root", "the template resolves outside the template root");

    private static string DefinitionsInside(string root, string file) =>
        Inside(root, file, "definitions_escapes_root", "the definitions file resolves outside the template root");

    /// <summary>
    /// The check a name-shape rule cannot make.
    /// </summary>
    /// <remarks>
    /// After following whatever the filesystem has there, is the answer still
    /// inside the root? A symlink is what this exists for — it passes every rule
    /// a name has and still points out.
    /// <para>
    /// The existence check is explicit: <see cref="RealPath"/> does NOT fail for
    /// a path that is not there. And the containment test is STRUCTURAL rather
    /// than a string prefix compare, which a sibling directory named
    /// <c>root-evil</c> would beat.
    /// </para>
    /// <para>
    /// The answer is the resolved path, and the files are opened through IT, so
    /// that what is opened is what was checked here.
    /// </para>
    /// </remarks>
    /// <exception cref="RejectedException">It is outside: the caller's kind and message.</exception>
    /// <exception cref="IOException">Nothing is there, or it cannot be reached.</exception>
    private static string Inside(string root, string file, string kind, string message)
    {
        var real = RealPath.Of(file);
        if (!System.IO.Path.Exists(real))
        {
            throw new FileNotFoundException($"no file at {file}, or no permission to reach it");
        }

        return IsInside(real, root) ? real : throw new RejectedException(kind, message);
    }

    /// <summary>What the file system throws for a path it cannot follow or read.</summary>
    private static bool IsSystemFailure(Exception error) =>
        error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException;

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
