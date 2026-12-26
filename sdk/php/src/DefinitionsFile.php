<?php

declare(strict_types=1);

namespace Shojiku;

use Shojiku\Exception\UsageException;

/**
 * Which file of a template holds its definitions, and whether every template
 * must have one.
 *
 * A calculation over the configured value: nothing here touches the file
 * system ({@see TemplateRoot} reads the file). A name nobody set is
 * `definitions.yml`, which a template may leave out. A name somebody set is
 * required, `definitions.yml` included: a misspelled name that read as "no
 * definitions" would silently switch off the checks they exist for.
 *
 * An unusable name throws {@see UsageException}, unlike an unusable template
 * name. A template name arrives with a request; this one is the application's
 * own setting, and is best reported where the client is built.
 */
final class DefinitionsFile
{
    public const DEFAULT_NAME = 'definitions.yml';

    /**
     * What counts as blank: ASCII whitespace and the ideographic space. A list
     * of its own because each language's `trim` removes a different set, and a
     * name has to be usable, or not, in all seven SDKs alike. The ideographic
     * space is matched as its three UTF-8 bytes, so no extension is needed.
     */
    private const ASCII_BLANKS = " \t\n\x0b\x0c\r";
    private const IDEOGRAPHIC_SPACE = "\u{3000}";

    private readonly string $name;
    private readonly bool $required;

    /**
     * @param ?string $configured the setting as it was given, null when nobody
     *                            gave one
     *
     * @throws UsageException on a name no template could use
     */
    public function __construct(?string $configured)
    {
        if ($configured !== null) {
            self::check($configured);
        }
        $this->name = $configured ?? self::DEFAULT_NAME;
        $this->required = $configured !== null;
    }

    public function name(): string
    {
        return $this->name;
    }

    public function required(): bool
    {
        return $this->required;
    }

    private static function check(string $name): void
    {
        if (self::only($name, self::ASCII_BLANKS)) {
            throw new UsageException('a definitions file name must not be empty');
        }

        $refusal = NameRules::refusal($name) ?? self::nothingLeft($name);
        if ($refusal !== null) {
            throw new UsageException(sprintf(
                '`%s` is not a definitions file name: %s',
                Text::bounded($name),
                $refusal,
            ));
        }
    }

    /**
     * `.` and `..` name directories, and Windows drops trailing dots and
     * spaces, so a name made of nothing else names no file.
     */
    private static function nothingLeft(string $name): ?string
    {
        return self::only($name, '.'.self::ASCII_BLANKS)
            ? 'nothing is left of it once trailing dots and spaces are removed'
            : null;
    }

    /**
     * Whether `$name` is made of the ASCII `$characters` and ideographic
     * spaces alone, an empty one included.
     */
    private static function only(string $name, string $characters): bool
    {
        return trim(str_replace(self::IDEOGRAPHIC_SPACE, '', $name), $characters) === '';
    }
}
