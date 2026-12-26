package jp.kengos.shojiku;

/**
 * Which file of a template holds its definitions, and whether every template must have one.
 *
 * <p>A calculation over the configured value: nothing here touches the file system ({@link
 * TemplateRoot} reads the file). A name nobody set is {@code definitions.yml}, which a template may
 * leave out. A name somebody set is required, {@code definitions.yml} included: a misspelled name
 * that read as "no definitions" would silently switch off the checks they exist for.
 *
 * <p>An unusable name throws {@link UsageException}, unlike an unusable template name. A template
 * name arrives with a request; this one is the application's own setting, and is best reported
 * where the client is built.
 */
final class DefinitionsFile {

  static final String DEFAULT_NAME = "definitions.yml";

  /**
   * What counts as blank: ASCII whitespace and the ideographic space.
   *
   * <p>A list of its own because each language's trim removes a different set, and a name has to be
   * usable, or not, in all seven SDKs alike. {@code \013} is the vertical tab.
   */
  private static final String BLANKS = " \t\n\013\f\r\u3000";

  private final String name;
  private final boolean required;

  /**
   * @param configured the setting as it was given, null when nobody gave one
   * @throws UsageException when no template could use the name
   */
  DefinitionsFile(String configured) {
    if (configured != null) {
      check(configured);
    }
    this.name = configured == null ? DEFAULT_NAME : configured;
    this.required = configured != null;
  }

  String name() {
    return name;
  }

  boolean required() {
    return required;
  }

  private static void check(String name) {
    if (name.chars().allMatch(character -> BLANKS.indexOf(character) >= 0)) {
      throw new UsageException("a definitions file name must not be empty");
    }
    String refusal = NameRules.refusal(name);
    if (refusal == null) {
      refusal = nothingLeft(name);
    }
    if (refusal != null) {
      throw new UsageException(
          "`" + Texts.bounded(name) + "` is not a definitions file name: " + refusal);
    }
  }

  // `.` and `..` name directories, and Windows drops trailing dots and spaces, so a name made of
  // nothing else names no file.
  private static String nothingLeft(String name) {
    return name.chars().allMatch(character -> character == '.' || BLANKS.indexOf(character) >= 0)
        ? "nothing is left of it once trailing dots and spaces are removed"
        : null;
  }
}
