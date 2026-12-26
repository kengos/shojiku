<?php

declare(strict_types=1);

namespace Shojiku;

use Shojiku\Exception\UsageException;

/**
 * Resolving a template NAME to the sources behind it.
 *
 * A name is an identifier, never a path. A bundle format will take this
 * lookup over later, so nothing outside this class may assume a directory is
 * how names resolve — callers ask for `"receipt_ja"` and get sources back.
 *
 * What a name may look like is {@see NameRules}, the same on every platform.
 * Which file holds the definitions, and whether it may be missing, is
 * {@see DefinitionsFile}.
 *
 * **This transport resolves to PATHS, not bytes.** The CLI reads files, so
 * reading the template here only to hand the child a copy of it would add a
 * rewrite between the operator's file and the render for no gain. What does
 * NOT change is that the name never becomes a path outside this class, and
 * that containment is proved after canonicalization rather than by the shape
 * of the string alone: of the template's directory, and of each file read
 * from it. The path answered is the one that was proved, so what was checked
 * is what is read.
 */
final class TemplateRoot
{
    public const TEMPLATE_FILE = 'templates.yml';

    /** The refusal, kind and message, of what leads out of the root. */
    private const TEMPLATE_ESCAPES = ['template_escapes_root', 'the template resolves outside the template root'];
    private const DEFINITIONS_ESCAPES = [
        'definitions_escapes_root',
        'the definitions file resolves outside the template root',
    ];

    public function __construct(
        private readonly string $path,
        private readonly DefinitionsFile $definitionsFile = new DefinitionsFile(null),
    ) {
    }

    public function path(): string
    {
        return $this->path;
    }

    /**
     * Resolves `$name`, or throws {@see TemplateRejected} naming why it will
     * not.
     *
     * Rejection is an exception INSIDE this class and a failed Result outside
     * it (see {@see Client::generate()}) — a hostile template name is a fact
     * about the request, not a bug in the calling program.
     *
     * @throws TemplateRejected
     * @throws UsageException when the name is not a string at all
     */
    public function resolve(mixed $name): Sources
    {
        $this->identifier($name);
        $this->reject($name);
        $root = $this->root();
        $real = $this->contained($root, $name);
        $template = $this->template($root, $real.DIRECTORY_SEPARATOR.self::TEMPLATE_FILE);
        $definitions = $this->definitions($root, $real.DIRECTORY_SEPARATOR.$this->definitionsFile->name());

        return Sources::atPaths(
            template: $template,
            definitions: $definitions,
            assetsDir: $real,
        );
    }

    /**
     * A name is an IDENTIFIER, so anything that is not a string is a bug in
     * the calling program rather than a hostile request.
     *
     * A BLANK string is the other case and stays a refused request: it can
     * arrive straight from a form field.
     *
     * @phpstan-assert string $name
     */
    private function identifier(mixed $name): void
    {
        if (is_string($name)) {
            return;
        }

        throw new UsageException(sprintf(
            'a template name must be a string; got %s. Sources you already hold go to `generateSource`.',
            get_debug_type($name),
        ));
    }

    /**
     * @throws TemplateRejected
     */
    private function reject(string $name): void
    {
        if (trim($name) === '') {
            throw new TemplateRejected('template_name', 'a template name must not be empty');
        }

        $refusal = NameRules::refusal($name);
        if ($refusal !== null) {
            throw new TemplateRejected('template_name', sprintf(
                '`%s` is not a template name: %s',
                Text::bounded($name),
                $refusal,
            ));
        }
    }

    /**
     * The real path of the root. Asked for once per template, and everything
     * else starts from the answer: were the root a link that changes meanwhile,
     * two answers would make a template look outside its own root.
     *
     * PHP remembers resolved paths for minutes, and would answer for a link
     * that another process has since changed. The whole memory is cleared
     * rather than one path's, because a directory on the way may be the link
     * that changed. `@` is there for the reason given at
     * {@see self::followed()}.
     *
     * @throws TemplateRejected
     */
    private function root(): string
    {
        clearstatcache(true);
        $root = @realpath($this->path);
        if ($root === false) {
            throw self::notFound();
        }

        return $root;
    }

    /**
     * The real path of the template's directory.
     *
     * @throws TemplateRejected
     */
    private function contained(string $root, string $name): string
    {
        return self::followed($root, $root.DIRECTORY_SEPARATOR.$name, ...self::TEMPLATE_ESCAPES)
            ?? throw self::notFound();
    }

    private static function notFound(): TemplateRejected
    {
        return new TemplateRejected('template_not_found', 'no template by that name');
    }

    /**
     * The check a name-shape rule cannot make: after following whatever the
     * filesystem has at `$path`, is the answer still inside the real root? A
     * symlink is what this exists for — it passes every rule above and still
     * points out. `$kind` and `$message` are the refusal of one that does; the
     * real path is answered otherwise, or null when there is nothing to
     * follow to, which each caller has its own answer for.
     *
     * `realpath()` returns FALSE for a path that does not exist rather than
     * raising, which is the php form of a trap every mirror has met: a
     * containment check that skipped that branch would compare a false
     * against a string and refuse for the wrong reason. It also warns about a
     * path `open_basedir` forbids; `@` keeps that from reaching an
     * application that turns warnings into exceptions.
     *
     * @throws TemplateRejected
     */
    private static function followed(string $root, string $path, string $kind, string $message): ?string
    {
        $real = @realpath($path);
        if ($real === false) {
            return null;
        }
        if (!self::inside($root, $real)) {
            throw new TemplateRejected($kind, $message);
        }

        return $real;
    }

    /**
     * Whether the real path `$real` is the real root or under it.
     *
     * STRUCTURAL, not a bare prefix compare: a sibling directory named
     * `<root>-evil` starts with the root's own path.
     */
    private static function inside(string $root, string $real): bool
    {
        return $real === $root || str_starts_with($real, $root.DIRECTORY_SEPARATOR);
    }

    /**
     * The template path the engine is given.
     *
     * @throws TemplateRejected
     */
    private function template(string $root, string $path): string
    {
        $real = self::followed($root, $path, ...self::TEMPLATE_ESCAPES);
        if ($real === null || !is_file($real) || !is_readable($real)) {
            throw new TemplateRejected(
                'template_unreadable',
                'the template could not be read',
                sprintf('%s is not a readable file', Text::bounded($path)),
            );
        }

        return $real;
    }

    /**
     * The definitions path the engine is given, or null for none.
     *
     * @throws TemplateRejected
     */
    private function definitions(string $root, string $path): ?string
    {
        $real = self::followed($root, $path, ...self::DEFINITIONS_ESCAPES);
        if ($this->definitionsFile->required()) {
            return $this->requiredDefinitions($real);
        }

        return $real !== null && is_file($real) ? $real : null;
    }

    /**
     * A definitions file the application named, `$real` being where it leads.
     *
     * @throws TemplateRejected
     */
    private function requiredDefinitions(?string $real): string
    {
        if ($real === null) {
            $this->unreadableDefinitions('no such file, a link that cannot be followed, or a path PHP may not open');
        }
        // Asked before opening: opening a FIFO blocks until something writes
        // to it.
        if (!@is_file($real)) {
            $this->unreadableDefinitions('the file is not a regular file');
        }
        $problem = Utf8File::problem($real);
        if ($problem !== null) {
            $this->unreadableDefinitions($problem);
        }

        return $real;
    }

    /**
     * @throws TemplateRejected
     */
    private function unreadableDefinitions(string $reason): never
    {
        throw new TemplateRejected(
            'definitions_unreadable',
            sprintf(
                'the definitions file `%s` could not be read',
                Text::bounded($this->definitionsFile->name()),
            ),
            $reason,
        );
    }
}
