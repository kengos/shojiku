// Which file of a template holds its definitions, and whether every template
// must have one.
//
// A calculation over the configured value: nothing here touches the file system
// (TemplateRoot reads the file). A name nobody set is `definitions.yml`, which a
// template may leave out. A name somebody set is required, `definitions.yml`
// included: a misspelled name that read as "no definitions" would silently
// switch off the checks they exist for.
//
// An unusable name throws, unlike an unusable template name. A template name
// arrives with a request; this one is the application's own setting, and is best
// reported where the client is built.

namespace Shojiku;

/// <summary>The definitions file of every template of one root.</summary>
internal sealed class DefinitionsFile
{
    internal const string DefaultName = "definitions.yml";

    /// <summary>
    /// What counts as blank: ASCII whitespace and the ideographic space.
    /// </summary>
    /// <remarks>
    /// A list of its own because each language's trim removes a different set, and
    /// a name has to be usable, or not, in all seven SDKs alike.
    /// </remarks>
    private const string Blanks = " \t\n\v\f\r\u3000";

    /// <param name="configured">The setting as it was given, null when nobody gave one.</param>
    /// <exception cref="UsageException">No template could use the name.</exception>
    internal DefinitionsFile(string? configured)
    {
        if (configured is not null)
        {
            Check(configured);
        }

        Name = configured ?? DefaultName;
        Required = configured is not null;
    }

    internal string Name { get; }

    internal bool Required { get; }

    private static void Check(string name)
    {
        if (name.All(Blanks.Contains))
        {
            throw new UsageException("a definitions file name must not be empty");
        }

        if ((NameRules.Refusal(name) ?? NothingLeft(name)) is { } refusal)
        {
            throw new UsageException($"`{Text.Bounded(name)}` is not a definitions file name: {refusal}");
        }
    }

    // `.` and `..` name directories, and Windows drops trailing dots and spaces,
    // so a name made of nothing else names no file.
    private static string? NothingLeft(string name) =>
        name.All(character => character == '.' || Blanks.Contains(character))
            ? "nothing is left of it once trailing dots and spaces are removed"
            : null;
}
