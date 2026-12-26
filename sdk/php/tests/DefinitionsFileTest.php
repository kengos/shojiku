<?php

declare(strict_types=1);

namespace Shojiku\Tests;

use PHPUnit\Framework\Attributes\After;
use PHPUnit\Framework\Attributes\Before;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Shojiku\Client;
use Shojiku\Configuration;
use Shojiku\DefinitionsFile;
use Shojiku\Diagnostic;
use Shojiku\Exception\UsageException;
use Shojiku\Result;
use Shojiku\Step;
use Shojiku\TemplateRejected;
use Shojiku\TemplateRoot;

/**
 * Naming the definitions file of a template root, driven from the client: the
 * file a template's definitions are read from, and what happens when it is not
 * there. A name nobody set and a name somebody set differ in more than the
 * name — the second makes the file REQUIRED — so both halves are here.
 */
final class DefinitionsFileTest extends TestCase
{
    use EngineFixtures;

    // The template binds `customer.rank`. NARROW does not declare it, so a
    // render that USED these definitions is refused with exactly the
    // diagnostics below, while a render that used none, or WIDE, has nothing to
    // say.
    private const NARROW = '{"version":"0.2.0","type":"object","properties":{"customer":{"type":"object",'
        .'"properties":{"name":{"type":"string","title":"名前"}}}}}';
    private const WIDE = '{"version":"0.2.0","type":"object","properties":{"customer":{"type":"object",'
        .'"properties":{"name":{"type":"string"},"rank":{"type":"string"}}}}}';

    private const SEPARATOR = 'a name is one segment, so `/` and `\\` are never part of it '
        .'(which is also what makes `..` traversal impossible)';
    private const CONTROL = 'it contains a control character';
    private const DRIVE = 'it is drive-relative, which Windows resolves against that drive\'s current directory';
    private const DEVICE = 'it is a reserved device name on Windows';
    private const NOTHING_LEFT = 'nothing is left of it once trailing dots and spaces are removed';

    private string $dir;
    private string $root;

    #[Before]
    public function buildRoot(): void
    {
        $this->dir = sys_get_temp_dir().'/shojiku-php-definitions-'.bin2hex(random_bytes(8));
        mkdir($this->dir, 0o700);
        $this->root = $this->dir.'/root';
        $this->write('root/receipt/templates.yml', $this->sourceTemplate($this->textItem('customer.rank')));
    }

    #[After]
    public function removeRoot(): void
    {
        self::remove($this->dir);
    }

    // ---- when no name is set ------------------------------------------------

    public function testUnsetUsesDefinitionsYml(): void
    {
        $this->write('root/receipt/definitions.yml', self::NARROW);

        $this->assertNarrowUsed($this->generate($this->named(null)));
    }

    public function testUnsetRendersWithoutDefinitionsWhenThereIsNoDefinitionsYml(): void
    {
        $this->assertNothingUndeclared($this->generate($this->named(null)));
    }

    public function testUnsetDoesNotGoLookingForAFileByAnotherName(): void
    {
        $this->write('root/receipt/definitions.json', self::NARROW);

        $this->assertNothingUndeclared($this->generate($this->named(null)));
    }

    /**
     * @return array<string, array{string}>
     */
    public static function linksThatReachNoFile(): array
    {
        return [
            'dangling' => ['nowhere.yml'],
            // There is nothing outside the root to have resolved to.
            'dangling out of the root' => ['../../outside/nowhere.yml'],
            'never ending' => ['definitions.yml'],
            'through a file' => ['templates.yml/definitions.yml'],
            'to a directory in the root' => ['../_shared'],
            'to the root itself' => ['..'],
        ];
    }

    #[DataProvider('linksThatReachNoFile')]
    public function testUnsetRendersWithoutADefinitionsYmlLinkThatReachesNoFile(string $target): void
    {
        mkdir($this->root.'/_shared');
        // PHP's own `symlink` will not make a link that goes through a file.
        exec(sprintf('ln -s %s %s', $target, escapeshellarg($this->root.'/receipt/definitions.yml')), $out, $status);
        self::assertSame(0, $status);

        $this->assertNothingUndeclared($this->generate($this->named(null)));
    }

    public function testUnsetRendersWithoutADefinitionsYmlThatIsADirectory(): void
    {
        mkdir($this->root.'/receipt/definitions.yml');

        $this->assertNothingUndeclared($this->generate($this->named(null)));
    }

    /**
     * @return array<string, array{string}>
     */
    public static function definitionsYmlLinksInTheRoot(): array
    {
        return [
            'relative' => ['../_shared/definitions.yml'],
            'absolute' => ['{dir}/root/_shared/definitions.yml'],
        ];
    }

    #[DataProvider('definitionsYmlLinksInTheRoot')]
    public function testUnsetFollowsADefinitionsYmlLinkInTheRoot(string $target): void
    {
        $this->write('root/_shared/definitions.yml', self::NARROW);
        $this->link(str_replace('{dir}', $this->dir, $target), 'root/receipt/definitions.yml');
        $this->link('root', 'alias');

        $this->assertNarrowUsed($this->generate($this->named(null)));
        $this->assertNarrowUsed($this->generate($this->named(null, $this->dir.'/alias')));
    }

    /**
     * @return array<string, array{string}>
     */
    public static function definitionsYmlLinksOutOfTheRoot(): array
    {
        return [
            'absolute' => ['{dir}/outside/definitions.yml'],
            'relative' => ['../../outside/definitions.yml'],
            'through another link' => ['../hop/definitions.yml'],
            'into a sibling sharing the prefix of the root' => ['../../root-evil/definitions.yml'],
            'to a directory' => ['../../outside'],
        ];
    }

    #[DataProvider('definitionsYmlLinksOutOfTheRoot')]
    public function testUnsetRefusesADefinitionsYmlLinkOutOfTheRoot(string $target): void
    {
        $this->write('outside/definitions.yml', self::NARROW);
        $this->write('root-evil/definitions.yml', self::NARROW);
        $this->link('../outside', 'root/hop');
        $this->link(str_replace('{dir}', $this->dir, $target), 'root/receipt/definitions.yml');

        $this->assertEscape($this->generate($this->named(null)));
    }

    // ---- when a name is set -------------------------------------------------

    public function testUsesTheFileByThatName(): void
    {
        $this->write('root/receipt/definitions.json', self::NARROW);

        $this->assertNarrowUsed($this->generate($this->named('definitions.json')));
    }

    public function testRendersATemplateThatKeepsToWhatTheFileDeclares(): void
    {
        $this->write('root/receipt/definitions.json', self::WIDE);

        $this->assertNothingUndeclared($this->generate($this->named('definitions.json')));
    }

    public function testIgnoresADefinitionsYmlBesideIt(): void
    {
        $this->write('root/receipt/definitions.json', self::NARROW);
        $this->write('root/receipt/definitions.yml', self::WIDE);

        $this->assertNarrowUsed($this->generate($this->named('definitions.json')));
    }

    public function testDoesNotFallBackToDefinitionsYmlWhenTheNamedFileIsMissing(): void
    {
        $this->write('root/receipt/definitions.yml', self::WIDE);

        $this->assertUnreadable($this->generate($this->named('definitions.json')), 'definitions.json', self::MISSING);
    }

    /** Naming the default is how an application says "required". */
    public function testRequiresDefinitionsYmlOnceItIsNamed(): void
    {
        $this->assertUnreadable($this->generate($this->named('definitions.yml')), 'definitions.yml', self::MISSING);
    }

    public function testReportsTheTemplateFirstWhenNeitherFileCanBeRead(): void
    {
        unlink($this->root.'/receipt/templates.yml');

        $failure = $this->generate($this->named('definitions.json'))->failure();

        self::assertNotNull($failure);
        self::assertSame(Step::Generate, $failure->step());
        self::assertSame('template_unreadable', $failure->kind());
        self::assertSame('the template could not be read', $failure->message());
        self::assertSame('io', $failure->cause()?->kind());
    }

    // ---- a named file that cannot be read -----------------------------------

    private const MISSING = 'no such file, a link that cannot be followed, or a path PHP may not open';
    private const NOT_REGULAR = 'the file is not a regular file';
    private const NOT_UTF8 = 'the file is not valid UTF-8';

    public function testRefusesADirectory(): void
    {
        mkdir($this->root.'/receipt/definitions.json');

        $this->assertUnreadable($this->generate($this->named('definitions.json')), 'definitions.json', self::NOT_REGULAR);
    }

    /**
     * Opening a FIFO nobody writes to blocks, so it has to be refused
     * unopened. The writers below let an open that should not happen return
     * (an empty, and so acceptable, file) instead of hanging the suite; they
     * go on writing because the engine would open the path a second time.
     */
    public function testRefusesAFifoWithoutOpeningIt(): void
    {
        $fifo = $this->root.'/receipt/definitions.json';
        exec('mkfifo '.escapeshellarg($fifo), $out, $status);
        self::assertSame(0, $status);
        $writer = proc_open(['timeout', '20', 'sh', '-c', 'while :; do : > "$0"; done', $fifo], [], $pipes);
        self::assertIsResource($writer);

        try {
            $result = $this->generate($this->named('definitions.json'));
        } finally {
            proc_terminate($writer);
            proc_close($writer);
        }

        $this->assertUnreadable($result, 'definitions.json', self::NOT_REGULAR);
    }

    public function testBoundsTheNameItEchoesBack(): void
    {
        $this->assertUnreadable(
            $this->generate($this->named(str_repeat('x', 100))),
            str_repeat('x', 80),
            self::MISSING,
        );
    }

    public function testANameTooLongForTheFileSystemFailsWithoutAWarning(): void
    {
        $this->assertUnreadable(
            $this->generate($this->named(str_repeat('x', 5000))),
            str_repeat('x', 80),
            self::MISSING,
        );
    }

    /**
     * @return array<string, array{string}>
     */
    public static function linksThatLeadNowhere(): array
    {
        return [
            'dangling' => ['nowhere.json'],
            // There is nothing outside the root to have resolved to.
            'dangling out of the root' => ['../../outside/nowhere.json'],
            'never ending' => ['definitions.json'],
        ];
    }

    #[DataProvider('linksThatLeadNowhere')]
    public function testRefusesALinkThatLeadsNowhere(string $target): void
    {
        $this->link($target, 'root/receipt/definitions.json');

        $this->assertUnreadable($this->generate($this->named('definitions.json')), 'definitions.json', self::MISSING);
    }

    /**
     * @return array<string, array{string}>
     */
    public static function otherEncodings(): array
    {
        return [
            // `名前` in Shift_JIS.
            'Shift_JIS' => ["{\"title\":\"\x96\xbc\x91\x4f\"}"],
            'UTF-16 with a byte order mark' => ["\xff\xfe{\x00}\x00"],
        ];
    }

    #[DataProvider('otherEncodings')]
    public function testRefusesAFileInAnotherEncoding(string $content): void
    {
        $this->write('root/receipt/definitions.json', $content);

        $this->assertUnreadable($this->generate($this->named('definitions.json')), 'definitions.json', self::NOT_UTF8);
    }

    public function testAcceptsUtf8WithAByteOrderMark(): void
    {
        $this->write('root/receipt/definitions.json', "\xef\xbb\xbf".self::NARROW);

        $this->assertNarrowUsed($this->generate($this->named('definitions.json')));
    }

    // ---- a named file that is a link ----------------------------------------

    public function testFollowsARelativeLinkToAFileElsewhereInTheRoot(): void
    {
        $this->write('root/_shared/definitions.json', self::NARROW);
        $this->link('../_shared/definitions.json', 'root/receipt/definitions.json');

        $this->assertNarrowUsed($this->generate($this->named('definitions.json')));
    }

    public function testFollowsAnAbsoluteLinkToAFileElsewhereInTheRoot(): void
    {
        $this->link($this->write('root/_shared/definitions.json', self::NARROW), 'root/receipt/definitions.json');

        $this->assertNarrowUsed($this->generate($this->named('definitions.json')));
    }

    /** What was checked is what the engine is handed: not the link again. */
    public function testHandsTheEngineTheResolvedPath(): void
    {
        $shared = $this->write('root/_shared/definitions.json', self::NARROW);
        $this->link('../_shared/definitions.json', 'root/receipt/definitions.json');

        $sources = (new TemplateRoot($this->root, new DefinitionsFile('definitions.json')))->resolve('receipt');

        self::assertSame(realpath($shared), $sources->definitions);
    }

    public function testRefusesALinkOutOfTheRoot(): void
    {
        $this->link($this->write('outside/definitions.json', self::NARROW), 'root/receipt/definitions.json');

        $this->assertEscape($this->generate($this->named('definitions.json')));
    }

    public function testRefusesADefinitionsYmlThatIsALinkOutOfTheRootOnceItIsNamed(): void
    {
        $this->link($this->write('outside/definitions.yml', self::NARROW), 'root/receipt/definitions.yml');

        $this->assertEscape($this->generate($this->named('definitions.yml')));
    }

    public function testRefusesALinkIntoASiblingSharingTheRootsPrefix(): void
    {
        $this->link($this->write('root-evil/definitions.json', self::NARROW), 'root/receipt/definitions.json');

        $this->assertEscape($this->generate($this->named('definitions.json')));
    }

    public function testRefusesALinkToADirectoryOutOfTheRootAsAnEscape(): void
    {
        mkdir($this->dir.'/outside');
        $this->link($this->dir.'/outside', 'root/receipt/definitions.json');

        $this->assertEscape($this->generate($this->named('definitions.json')));
    }

    public function testRefusesALinkToTheRootItselfAsNotAFile(): void
    {
        $this->link('..', 'root/receipt/definitions.json');

        $this->assertUnreadable($this->generate($this->named('definitions.json')), 'definitions.json', self::NOT_REGULAR);
    }

    /**
     * What a link is changed to by another process: PHP forgets a path it
     * resolved when PHP itself changes it, and not when anyone else does.
     *
     * @return array<string, array{string}>
     */
    public static function changesFromOutside(): array
    {
        return [
            'the file itself' => ['ln -sfn ../../outside/definitions.json root/receipt/definitions.json'],
            'a directory on the way to it' => ['mv root/_shared root/_kept && ln -s ../outside root/_shared'],
        ];
    }

    #[DataProvider('changesFromOutside')]
    public function testJudgesALinkAsItIsNowRatherThanAsItWas(string $change): void
    {
        $shared = $this->write('root/_shared/definitions.json', self::NARROW);
        $this->write('outside/definitions.json', self::WIDE);
        $this->link('../_shared/definitions.json', 'root/receipt/definitions.json');
        // The root itself rather than a client: a render deletes its workspace,
        // and any `unlink` makes PHP forget every path.
        $root = new TemplateRoot($this->root, new DefinitionsFile('definitions.json'));
        self::assertSame($shared, $root->resolve('receipt')->definitions);

        exec('cd '.escapeshellarg($this->dir).' && '.$change, $out, $status);
        self::assertSame(0, $status);

        try {
            $root->resolve('receipt');
            self::fail('the link was judged as it was');
        } catch (TemplateRejected $rejected) {
            self::assertSame('definitions_escapes_root', $rejected->kind());
        }
    }

    // ---- under `open_basedir` -----------------------------------------------

    public function testALinkToAPlacePhpMayNotOpenIsAFailedResult(): void
    {
        $this->link($this->write('outside/definitions.json', self::NARROW), 'root/receipt/definitions.json');

        self::assertSame(
            [
                'definitions_unreadable',
                'the definitions file `definitions.json` could not be read',
                'io',
                self::MISSING,
            ],
            $this->generateUnderOpenBasedir(),
        );
    }

    public function testATemplateLinkToAPlacePhpMayNotOpenIsAFailedResult(): void
    {
        $this->write('outside/templates.yml', 'version: 0.1.0');
        rename($this->root.'/receipt', $this->root.'/kept');
        $this->link($this->dir.'/outside', 'root/receipt');

        self::assertSame(
            ['template_not_found', 'no template by that name', null, null],
            $this->generateUnderOpenBasedir(),
        );
    }

    public function testATemplateRootPhpMayNotOpenIsAFailedResult(): void
    {
        $this->write('outside/receipt/templates.yml', 'version: 0.1.0');

        self::assertSame(
            ['template_not_found', 'no template by that name', null, null],
            $this->generateUnderOpenBasedir($this->dir.'/outside'),
        );
    }

    /**
     * The failure of a client in a process of its own, because `open_basedir`
     * cannot be lifted again. Its error handler is the common one: every
     * warning that `@` does not silence becomes an exception.
     */
    private function generateUnderOpenBasedir(?string $templates = null): mixed
    {
        $engine = $this->write('root/engine', '');
        chmod($engine, 0o700);
        $script = $this->write('root/child.php', <<<'PHP'
            <?php
            [, $bootstrap, $package, $root, $templates] = $argv;
            require $bootstrap;
            ini_set('open_basedir', $package.PATH_SEPARATOR.$root);
            set_error_handler(static function (int $severity, string $message): bool {
                if ((error_reporting() & $severity) === 0) {
                    return false;
                }
                throw new ErrorException($message, 0, $severity);
            });
            $client = new Shojiku\Client(
                templates: $templates,
                binary: $root.'/engine',
                env: false,
                definitionsFile: 'definitions.json',
            );
            $failure = $client->generate('receipt')->failure();
            echo json_encode([
                $failure?->kind(),
                $failure?->message(),
                $failure?->cause()?->kind(),
                $failure?->cause()?->message(),
            ]);
            PHP);
        $package = dirname(__DIR__);
        $command = [
            PHP_BINARY,
            $script,
            $package.'/tests/bootstrap.php',
            $package,
            $this->root,
            $templates ?? $this->root,
        ];
        exec(implode(' ', array_map(escapeshellarg(...), $command)).' 2>&1', $out, $status);
        $output = implode("\n", $out);
        self::assertSame(0, $status, $output);

        return json_decode($output, true, flags: JSON_THROW_ON_ERROR);
    }

    public function testAppliesADotDotAfterTheLinkBeforeIt(): void
    {
        // Collapsing `hop/..` as text would answer with the file inside.
        mkdir($this->dir.'/outside/sub', 0o700, true);
        $this->write('outside/x.json', self::NARROW);
        $this->write('root/receipt/x.json', self::WIDE);
        $this->link($this->dir.'/outside/sub', 'root/receipt/hop');
        $this->link('hop/../x.json', 'root/receipt/definitions.json');

        $this->assertEscape($this->generate($this->named('definitions.json')));
    }

    // ---- the shape of the root ----------------------------------------------

    /**
     * @return array<string, array{string, string}>
     */
    public static function relativeRoots(): array
    {
        return [
            '`.`' => ['root', '.'],
            'a relative root' => ['', 'root/'],
        ];
    }

    #[DataProvider('relativeRoots')]
    public function testAcceptsARelativeRoot(string $from, string $templates): void
    {
        $this->link($this->write('root/_shared/definitions.json', self::NARROW), 'root/receipt/definitions.json');
        $previous = getcwd();
        self::assertIsString($previous);

        try {
            chdir($this->dir.'/'.$from);
            $result = $this->generate($this->named('definitions.json', $templates));
        } finally {
            chdir($previous);
        }

        $this->assertNarrowUsed($result);
    }

    public function testATemplateLinkThroughALinkOutOfTheRootIsRefused(): void
    {
        $this->write('outside/sub/templates.yml', 'version: 0.1.0');
        $this->link($this->dir.'/outside', 'root/hop');
        rename($this->root.'/receipt', $this->root.'/kept');
        $this->link('hop/sub', 'root/receipt');

        $this->assertTemplateEscapes($this->generate($this->named(null)));
    }

    public function testATemplateLinkAppliesADotDotAfterTheLinkBeforeIt(): void
    {
        $this->write('outside/x/templates.yml', 'version: 0.1.0');
        mkdir($this->dir.'/outside/sub');
        $this->link($this->dir.'/outside/sub', 'root/hop');
        rename($this->root.'/receipt', $this->root.'/x');
        $this->link('hop/../x', 'root/receipt');

        $this->assertTemplateEscapes($this->generate($this->named(null)));
    }

    public function testUsesARootUnderALinkedDirectoryWithAnAbsoluteLinkInside(): void
    {
        $this->write('root/receipt/definitions.yml', self::NARROW);
        rename($this->root.'/receipt', $this->root.'/kept');
        $this->link($this->root.'/kept', 'root/receipt');
        $this->link($this->dir, 'alias');

        $this->assertNarrowUsed($this->generate($this->named(null, $this->dir.'/alias/root')));
    }

    public function testUsesAnAbsoluteLinkInsideARelativeRoot(): void
    {
        $this->write('root/receipt/definitions.yml', self::NARROW);
        rename($this->root.'/receipt', $this->root.'/kept');
        $this->link($this->root.'/kept', 'root/receipt');
        $previous = getcwd();
        self::assertIsString($previous);

        try {
            chdir($this->dir);
            $result = $this->generate($this->named(null, 'root'));
        } finally {
            chdir($previous);
        }

        $this->assertNarrowUsed($result);
    }

    public function testUsesALinkTargetWhoseNameStartsWithTwoDots(): void
    {
        $this->write('root/receipt/definitions.yml', self::NARROW);
        rename($this->root.'/receipt', $this->root.'/..shared');
        $this->link('..shared', 'root/receipt');

        $this->assertNarrowUsed($this->generate($this->named(null)));
    }

    // ---- where the name comes from ------------------------------------------

    private function twoFiles(): void
    {
        $this->write('root/receipt/narrow.json', self::NARROW);
        $this->write('root/receipt/wide.json', self::WIDE);
    }

    public function testTakesTheConfiguredNameWhenTheClientIsGivenNone(): void
    {
        $this->twoFiles();
        Configuration::configure(['definitionsFile' => 'narrow.json']);

        $this->assertNarrowUsed($this->generate($this->named(null)));
    }

    public function testPrefersTheClientsOwnNameToTheConfiguredOne(): void
    {
        $this->twoFiles();
        Configuration::configure(['definitionsFile' => 'narrow.json']);

        $this->assertNothingUndeclared($this->generate($this->named('wide.json')));
    }

    public function testUsesTheNameOnAStrictClient(): void
    {
        $this->twoFiles();

        $this->assertNarrowUsed($this->generate($this->named('narrow.json', strict: true)));
    }

    public function testUsesTheNameWithTheRootFromTheEnvironment(): void
    {
        $this->twoFiles();
        putenv('SHOJIKU_TEMPLATE_ROOT='.$this->root);

        try {
            $client = new Client(
                fontDirs: $this->fontDirs(),
                localeDirs: $this->localeDirs(),
                binary: $this->engineBinary(),
                definitionsFile: 'narrow.json',
            );
            $result = $this->generate($client);
        } finally {
            putenv('SHOJIKU_TEMPLATE_ROOT');
        }

        $this->assertNarrowUsed($result);
    }

    // ---- names it refuses ---------------------------------------------------

    /**
     * @return array<string, array{string, string, string}>
     */
    public static function refusedNames(): array
    {
        return [
            'a POSIX absolute path' => ['/etc/passwd', '/etc/passwd', self::SEPARATOR],
            'a Windows absolute path' => ['C:\\Windows\\system32', 'C:\\Windows\\system32', self::SEPARATOR],
            'a drive-relative name' => ['C:receipt', 'C:receipt', self::DRIVE],
            'a UNC path' => ['\\\\host\\share', '\\\\host\\share', self::SEPARATOR],
            'parent traversal' => ['../definitions.yml', '../definitions.yml', self::SEPARATOR],
            'traversal in the middle' => ['receipt/../../etc', 'receipt/../../etc', self::SEPARATOR],
            'a nested POSIX path' => ['business/receipt', 'business/receipt', self::SEPARATOR],
            'a nested Windows path' => ['business\\receipt', 'business\\receipt', self::SEPARATOR],
            // `trim` with no list of its own would call this one blank.
            'a NUL alone' => ["\0", '', self::CONTROL],
            'an embedded NUL' => ["rec\x00eipt", 'receipt', self::CONTROL],
            'a newline' => ["receipt\nextra", 'receiptextra', self::CONTROL],
            'a DEL character' => ["rec\x7feipt", 'receipt', self::CONTROL],
            // Nothing is left of this one either; the control character is said first.
            'dots and a newline' => ["..\n", '..', self::CONTROL],
            'the CON device' => ['CON', 'CON', self::DEVICE],
            'a lowercase device' => ['nul', 'nul', self::DEVICE],
            'a device with an extension' => ['PRN.yml', 'PRN.yml', self::DEVICE],
            'a numbered serial device' => ['COM1', 'COM1', self::DEVICE],
            'a numbered printer device' => ['LPT9', 'LPT9', self::DEVICE],
            'a device with a trailing dot' => ['CON.', 'CON.', self::DEVICE],
            'a device with a trailing space' => ['CON ', 'CON ', self::DEVICE],
            'the current directory' => ['.', '.', self::NOTHING_LEFT],
            'the parent directory' => ['..', '..', self::NOTHING_LEFT],
            'nothing but dots' => ['...', '...', self::NOTHING_LEFT],
            'nothing but dots and spaces' => ['. . ', '. . ', self::NOTHING_LEFT],
            'nothing but a dot and an ideographic space' => [".\u{3000}", ".\u{3000}", self::NOTHING_LEFT],
            'a long name, bounded' => [str_repeat('x', 200).'/', str_repeat('x', 80), self::SEPARATOR],
        ];
    }

    #[DataProvider('refusedNames')]
    public function testRefusesAName(string $name, string $echoed, string $reason): void
    {
        $this->assertMisuse($name, sprintf('`%s` is not a definitions file name: %s', $echoed, $reason));
    }

    /**
     * One list of blanks for every SDK, rather than each language's own.
     *
     * @return array<string, array{string}>
     */
    public static function blankNames(): array
    {
        return [
            'an empty name' => [''],
            'a name of spaces' => ['   '],
            'a name of ASCII whitespace' => [" \t\n\x0b\x0c\r"],
            'a name of ideographic spaces' => ["\u{3000}\u{3000}"],
        ];
    }

    #[DataProvider('blankNames')]
    public function testRefusesABlankNameAsEmpty(string $name): void
    {
        $this->assertMisuse($name, 'a definitions file name must not be empty');
    }

    /**
     * @return array<string, array{mixed}>
     */
    public static function nonStrings(): array
    {
        return [
            'an integer' => [7],
            'a float' => [1.5],
            'true' => [true],
            'false' => [false],
            'a list' => [['definitions.json']],
            'an empty list' => [[]],
            'an object' => [new \stdClass()],
            'an object with a string form' => [new \Exception('definitions.json')],
        ];
    }

    /**
     * Without `strict_types` PHP turns a scalar into the string a parameter
     * asks for, and with it throws a `TypeError`: neither may be what a caller
     * sees, so the client is built from a file of each kind.
     */
    #[DataProvider('nonStrings')]
    public function testAValueThatIsNotAStringIsMisuseWhateverTheCallersTypingMode(mixed $value): void
    {
        foreach ([0, 1] as $strict) {
            $build = require $this->write("caller{$strict}.php", <<<PHP
                <?php
                declare(strict_types={$strict});
                return static fn (mixed \$name) => new Shojiku\Client(
                    binary: '/nonexistent',
                    env: false,
                    definitionsFile: \$name,
                );
                PHP);
            self::assertInstanceOf(\Closure::class, $build);

            try {
                $build($value);
                self::fail('the value was accepted');
            } catch (UsageException $e) {
                self::assertSame('`definitionsFile` takes a string', $e->getMessage());
            }
        }
    }

    #[DataProvider('nonStrings')]
    public function testAConfiguredValueThatIsNotAStringIsMisuse(mixed $value): void
    {
        $this->expectException(UsageException::class);
        $this->expectExceptionMessage('`definitionsFile` takes a string');

        Configuration::configure(['definitionsFile' => $value]);
    }

    public function testRefusesAConfiguredNameWhenAClientIsBuiltNotWhenItIsSet(): void
    {
        Configuration::configure(['definitionsFile' => '..']);

        $this->assertMisuse(null, '`..` is not a definitions file name: '.self::NOTHING_LEFT);
    }

    // ---- names it accepts ---------------------------------------------------

    /**
     * What the rules above must not catch: dots and spaces are refused only
     * when nothing else is there.
     *
     * @return array<string, array{string}>
     */
    public static function acceptedNames(): array
    {
        return [
            'a leading dot' => ['.definitions'],
            'two leading dots' => ['..definitions.json'],
            'a space inside' => ['my definitions.json'],
            'Japanese' => ['定義.json'],
        ];
    }

    #[DataProvider('acceptedNames')]
    public function testReadsAnAcceptedName(string $name): void
    {
        $this->write('root/receipt/'.$name, self::NARROW);

        $this->assertNarrowUsed($this->generate($this->named($name)));
    }

    /** In no list of blanks, so it is a name like any other. */
    public function testANoBreakSpaceIsANameRatherThanABlank(): void
    {
        $this->assertUnreadable($this->generate($this->named("\u{a0}")), "\u{a0}", self::MISSING);
    }

    // ---- helpers ------------------------------------------------------------

    private function named(?string $definitionsFile, ?string $templates = null, ?bool $strict = null): Client
    {
        return new Client(
            templates: $templates ?? $this->root,
            fontDirs: $this->fontDirs(),
            localeDirs: $this->localeDirs(),
            binary: $this->engineBinary(),
            strict: $strict,
            env: false,
            definitionsFile: $definitionsFile,
        );
    }

    private function generate(Client $client): Result
    {
        return $client->generate('receipt', ['customer' => ['name' => 'Yamada Shoji K.K.', 'rank' => 'gold']]);
    }

    /** Built over a binary that is not there: the name is checked first. */
    private function assertMisuse(?string $name, string $message): void
    {
        try {
            new Client(binary: '/nonexistent', env: false, definitionsFile: $name);
            self::fail('the name was accepted');
        } catch (UsageException $e) {
            self::assertSame($message, $e->getMessage());
        }
    }

    private function assertNarrowUsed(Result $result): void
    {
        self::assertTrue($result->failed());
        self::assertSame('document', $result->failure()?->kind(), (string) $result->failure());
        self::assertSame(
            [
                ['params_unknown_key', null, 'warning'],
                ['unknown_data_key', 'sections.body.items[0]', 'error'],
            ],
            array_map(
                static fn (Diagnostic $d) => [$d->code(), $d->path(), $d->severity()],
                $result->diagnostics(),
            ),
        );
    }

    private function assertNothingUndeclared(Result $result): void
    {
        self::assertTrue($result->success(), (string) $result->failure());
        self::assertSame([], $result->diagnostics());
    }

    private function assertUnreadable(Result $result, string $name, string $reason): void
    {
        $failure = $result->failure();
        self::assertNotNull($failure);
        self::assertSame([], $result->diagnostics());
        self::assertSame(Step::Generate, $failure->step());
        self::assertSame('definitions_unreadable', $failure->kind());
        self::assertSame(sprintf('the definitions file `%s` could not be read', $name), $failure->message());
        $cause = $failure->cause();
        self::assertNotNull($cause);
        self::assertSame(Step::Generate, $cause->step());
        self::assertSame('io', $cause->kind());
        self::assertSame($reason, $cause->message());
        self::assertNull($cause->cause());
    }

    private function assertEscape(Result $result): void
    {
        $failure = $result->failure();
        self::assertNotNull($failure);
        self::assertSame([], $result->diagnostics());
        self::assertSame(Step::Generate, $failure->step());
        self::assertSame('definitions_escapes_root', $failure->kind());
        self::assertSame('the definitions file resolves outside the template root', $failure->message());
        self::assertNull($failure->cause());
    }

    private function assertTemplateEscapes(Result $result): void
    {
        $failure = $result->failure();
        self::assertNotNull($failure);
        self::assertSame('template_escapes_root', $failure->kind(), (string) $failure);
    }

    private function write(string $path, string $content): string
    {
        $file = $this->dir.'/'.$path;
        if (!is_dir(dirname($file))) {
            mkdir(dirname($file), 0o700, true);
        }
        file_put_contents($file, $content);

        return $file;
    }

    private function link(string $target, string $path): void
    {
        $file = $this->dir.'/'.$path;
        if (!is_dir(dirname($file))) {
            mkdir(dirname($file), 0o700, true);
        }
        symlink($target, $file);
    }

    private static function remove(string $path): void
    {
        if (!is_link($path) && is_dir($path)) {
            foreach (array_diff(scandir($path) ?: [], ['.', '..']) as $entry) {
                self::remove($path.'/'.$entry);
            }
            rmdir($path);

            return;
        }
        unlink($path);
    }
}
