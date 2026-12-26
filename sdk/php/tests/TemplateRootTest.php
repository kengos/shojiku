<?php

declare(strict_types=1);

namespace Shojiku\Tests;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Shojiku\Client;
use Shojiku\Configuration;
use Shojiku\Exception\UsageException;
use Shojiku\Result;
use Shojiku\Step;
use Shojiku\TemplateRoot;

/**
 * The hardening, one test per claim.
 *
 * The rejection rules are the UNION across platforms, so every one of these
 * is refused on this machine too — a template name that is valid on one
 * machine has to be valid on all of them, which is the only way the same
 * application deploys to both.
 *
 * Hostile control characters are written as PHP ESCAPES, never as raw bytes:
 * a raw one makes the whole file binary-classified and silently absent from
 * every `grep`.
 */
final class TemplateRootTest extends TestCase
{
    use EngineFixtures;
    use StubBinary;

    /**
     * @return array<string, array{string}>
     */
    public static function refusedNames(): array
    {
        return [
            'empty' => [''],
            'blank' => ['   '],
            'absolute posix' => ['/etc/passwd'],
            'traversal' => ['../receipt'],
            'nested' => ['business/receipt'],
            'backslash separator' => ['business\\receipt'],
            'windows absolute' => ['\\\\host\\share'],
            'drive relative' => ['C:receipt'],
            'nul byte' => ["recei\x00pt"],
            'escape byte' => ["recei\x1bpt"],
            'del byte' => ["recei\x7fpt"],
            'reserved device' => ['CON'],
            'reserved device lowercase' => ['nul'],
            'reserved device with extension' => ['CON.yml'],
            'reserved device with trailing dot' => ['CON.'],
            'reserved device with trailing space' => ['CON '],
            'reserved port device' => ['COM1'],
        ];
    }

    #[DataProvider('refusedNames')]
    public function testAHostileNameIsARefusedRequestRatherThanAnException(string $name): void
    {
        $result = $this->client()->generate($name, []);

        self::assertTrue($result->failed(), sprintf('`%s` was not refused', addcslashes($name, "\0..\37")));
        $failure = $result->failure();
        self::assertNotNull($failure);
        self::assertSame('template_name', $failure->kind());
        self::assertSame(Step::Generate, $failure->step());
    }

    public function testAMissingNameIsRefusedAsNotFound(): void
    {
        $result = $this->client()->generate('no-such-template', []);

        $failure = $result->failure();
        self::assertNotNull($failure);
        self::assertSame('template_not_found', $failure->kind());
    }

    /**
     * @return array<string, array{string}>
     */
    public static function namesTheFileSystemRefuses(): array
    {
        return [
            'longer than a file name may be' => [str_repeat('x', 300)],
            'longer than a path may be' => [str_repeat('x', 5000)],
            'a link that never ends' => ['loop'],
        ];
    }

    #[DataProvider('namesTheFileSystemRefuses')]
    public function testANameTheFileSystemRefusesIsNotFound(string $name): void
    {
        $this->inTempDir(function (string $root) use ($name): void {
            symlink('loop', $root.'/loop');

            $this->assertRefused(
                $this->client(['templates' => $root])->generate($name, []),
                'template_not_found',
                'no template by that name',
            );
        });
    }

    public function testADirectoryWithoutATemplateFileIsRefusedAsUnreadable(): void
    {
        $this->inTempDir(function (string $root): void {
            mkdir($root.'/empty');
            // A directory where `templates.yml` belongs, not a chmod: the gate
            // container runs as ROOT, and root ignores permission bits, so a
            // `chmod 000` fixture would pass for the wrong reason.
            mkdir($root.'/empty/templates.yml');

            $failure = $this->client(['templates' => $root])->generate('empty', [])->failure();

            self::assertNotNull($failure);
            self::assertSame('template_unreadable', $failure->kind());
            self::assertNotNull($failure->cause());
            self::assertSame('io', $failure->cause()?->kind());
        });
    }

    public function testASymlinkOutOfTheRootIsRefusedAfterCanonicalization(): void
    {
        $this->inTempDir(function (string $dir): void {
            mkdir($dir.'/root');
            mkdir($dir.'/outside');
            file_put_contents($dir.'/outside/templates.yml', "version: 0.1.0\nname: x\n");
            symlink($dir.'/outside', $dir.'/root/escape');

            $failure = $this->client(['templates' => $dir.'/root'])->generate('escape', [])->failure();

            self::assertNotNull($failure);
            self::assertSame('template_escapes_root', $failure->kind());
        });
    }

    public function testASiblingDirectorySharingTheRootsPrefixIsNotInsideIt(): void
    {
        // A prefix compare would accept `<root>-evil`; the containment test is
        // structural for exactly this case.
        $this->inTempDir(function (string $dir): void {
            mkdir($dir.'/root');
            mkdir($dir.'/root-evil');
            file_put_contents($dir.'/root-evil/templates.yml', "version: 0.1.0\nname: x\n");
            symlink($dir.'/root-evil', $dir.'/root/evil');

            $failure = $this->client(['templates' => $dir.'/root'])->generate('evil', [])->failure();

            self::assertNotNull($failure);
            self::assertSame('template_escapes_root', $failure->kind());
        });
    }

    /**
     * @return array<string, array{string}>
     */
    public static function templateFileLinksOutOfTheRoot(): array
    {
        return [
            'absolute' => ['{dir}/outside/templates.yml'],
            'relative' => ['../../outside/templates.yml'],
            'through another link' => ['../hop/templates.yml'],
            'into a sibling sharing the prefix of the root' => ['../../root-evil/templates.yml'],
            'to a directory' => ['../../outside'],
        ];
    }

    #[DataProvider('templateFileLinksOutOfTheRoot')]
    public function testATemplateFileLinkedOutOfTheRootIsRefusedBeforeTheEngineRuns(string $target): void
    {
        $this->inTempDir(function (string $dir) use ($target): void {
            foreach (['root/receipt', 'outside', 'root-evil'] as $made) {
                mkdir($dir.'/'.$made, 0o700, true);
            }
            foreach (['outside', 'root-evil'] as $elsewhere) {
                file_put_contents($dir.'/'.$elsewhere.'/templates.yml', $this->sourceTemplate($this->textItem('name')));
            }
            symlink('../outside', $dir.'/root/hop');
            symlink(str_replace('{dir}', $dir, $target), $dir.'/root/receipt/templates.yml');
            // The template is reported first, so this one says nothing.
            symlink('../../outside', $dir.'/root/receipt/definitions.yml');
            $engine = $this->stubBinary($dir, 'touch '.escapeshellarg($dir.'/called'));

            $result = $this->client(['templates' => $dir.'/root', 'binary' => $engine])->generate('receipt', []);

            $this->assertRefused(
                $result,
                'template_escapes_root',
                'the template resolves outside the template root',
            );
            self::assertFileDoesNotExist($dir.'/called');
        });
    }

    /**
     * @return array<string, array{string}>
     */
    public static function templateFileLinksInTheRoot(): array
    {
        return [
            'relative' => ['../_shared/templates.yml'],
            'absolute' => ['{dir}/root/_shared/templates.yml'],
        ];
    }

    #[DataProvider('templateFileLinksInTheRoot')]
    public function testATemplateFileLinkedInsideTheRootRenders(string $target): void
    {
        $this->inTempDir(function (string $dir) use ($target): void {
            mkdir($dir.'/root/receipt', 0o700, true);
            mkdir($dir.'/root/_shared');
            $shared = $dir.'/root/_shared/templates.yml';
            file_put_contents($shared, $this->sourceTemplate($this->textItem('name')));
            symlink(str_replace('{dir}', $dir, $target), $dir.'/root/receipt/templates.yml');
            symlink('root', $dir.'/alias');

            foreach (['/root', '/alias'] as $root) {
                $result = $this->client(['templates' => $dir.$root])->generate('receipt', ['name' => 'Yamada']);

                self::assertTrue($result->success(), (string) $result->failure());
                // What was checked is what the engine is handed: not the link again.
                self::assertSame(realpath($shared), (new TemplateRoot($dir.$root))->resolve('receipt')->template);
            }
        });
    }

    /**
     * @return array<string, array{string}>
     */
    public static function templateFileLinksThatLeadNowhere(): array
    {
        return [
            'dangling' => ['nowhere.yml'],
            // There is nothing outside the root to have resolved to.
            'dangling out of the root' => ['../../outside/nowhere.yml'],
            'never ending' => ['templates.yml'],
        ];
    }

    #[DataProvider('templateFileLinksThatLeadNowhere')]
    public function testATemplateFileLinkThatLeadsNowhereIsUnreadable(string $target): void
    {
        $this->inTempDir(function (string $root) use ($target): void {
            mkdir($root.'/receipt');
            symlink($target, $root.'/receipt/templates.yml');

            $this->assertRefused(
                $this->client(['templates' => $root])->generate('receipt', []),
                'template_unreadable',
                'the template could not be read',
                'io',
            );
        });
    }

    /**
     * What another process changes: PHP forgets a path it resolved when PHP
     * itself changes it, and not when anyone else does.
     *
     * @return iterable<string, array{string, string, string}>
     */
    public static function changesFromOutside(): iterable
    {
        foreach (['template' => 'templates.yml', 'definitions' => 'definitions.yml'] as $source => $file) {
            yield $file.' itself' => [$source, 'old/'.$file, 'ln -sfn ../new/'.$file.' receipt/'.$file];
            yield 'a directory on the way to '.$file => [$source, 'current/'.$file, 'ln -sfn new current'];
        }
    }

    #[DataProvider('changesFromOutside')]
    public function testFollowsALinkAsItIsNowRatherThanAsItWas(string $source, string $target, string $change): void
    {
        $this->inTempDir(function (string $dir) use ($source, $target, $change): void {
            $dir = (string) realpath($dir);
            $file = basename($target);
            foreach (['old', 'new', 'receipt'] as $made) {
                mkdir($dir.'/'.$made);
                file_put_contents($dir.'/'.$made.'/templates.yml', 'version: 0.1.0');
                file_put_contents($dir.'/'.$made.'/definitions.yml', '{}');
            }
            symlink('old', $dir.'/current');
            unlink($dir.'/receipt/'.$file);
            symlink('../'.$target, $dir.'/receipt/'.$file);
            // The root itself rather than a client: a render deletes its
            // workspace, and any `unlink` makes PHP forget every path.
            $root = new TemplateRoot($dir);
            self::assertSame($dir.'/old/'.$file, get_object_vars($root->resolve('receipt'))[$source]);

            exec('cd '.escapeshellarg($dir).' && '.$change, $out, $status);
            self::assertSame(0, $status);

            self::assertSame($dir.'/new/'.$file, get_object_vars($root->resolve('receipt'))[$source]);
        });
    }

    /**
     * A deployment that points its root at a new release may do so between any
     * two steps of a lookup, so one lookup has to stay with the release it
     * began in. The lookups run in a process of their own, which remembers no
     * resolved path (as under `open_basedir`): the memory would hide a second
     * look at the root.
     */
    public function testALookupStaysInTheRootItBeganIn(): void
    {
        $this->inTempDir(function (string $dir): void {
            foreach (['1', '2'] as $release) {
                mkdir($dir.'/'.$release.'/receipt', 0o700, true);
                file_put_contents($dir.'/'.$release.'/receipt/templates.yml', 'version: 0.1.0');
                file_put_contents($dir.'/'.$release.'/receipt/definitions.yml', '{}');
            }
            symlink('1', $dir.'/current');
            file_put_contents($dir.'/lookups.php', <<<'PHP'
                <?php
                [, $bootstrap, $templates] = $argv;
                require $bootstrap;
                $root = new Shojiku\TemplateRoot($templates);
                for ($lookup = 0; $lookup < 3000; ++$lookup) {
                    $root->resolve('receipt');
                }
                echo 'every lookup resolved';
                PHP);
            $lookups = proc_open(
                [PHP_BINARY, '-d', 'realpath_cache_size=0', $dir.'/lookups.php', __DIR__.'/bootstrap.php', $dir.'/current'],
                [1 => ['file', $dir.'/output', 'a'], 2 => ['file', $dir.'/output', 'a']],
                $pipes,
            );
            self::assertIsResource($lookups);

            for ($turn = 0; proc_get_status($lookups)['running']; ++$turn) {
                symlink($turn % 2 === 0 ? '2' : '1', $dir.'/next');
                rename($dir.'/next', $dir.'/current');
            }
            proc_close($lookups);

            self::assertSame('every lookup resolved', file_get_contents($dir.'/output'));
        });
    }

    public function testAMissingRootIsRefusedRatherThanCompared(): void
    {
        // `realpath()` returns FALSE for a path that does not exist rather
        // than raising; a containment check that skipped that branch would
        // compare a false against a string.
        $failure = $this->client(['templates' => '/nonexistent-root'])->generate('receipt', [])->failure();

        self::assertNotNull($failure);
        self::assertSame('template_not_found', $failure->kind());
    }

    public function testANameThatIsNotAStringIsProgrammerMisuse(): void
    {
        $this->expectException(UsageException::class);
        $this->expectExceptionMessageMatches('/must be a string; got int/');
        $this->client()->generate(42, []);
    }

    public function testTheRejectionMessageBoundsWhatItEchoes(): void
    {
        $failure = $this->client()->generate(str_repeat('a', 500).'/x', [])->failure();

        self::assertNotNull($failure);
        // Bounded to the echo limit plus the message around it — what matters
        // is that a hostile name cannot make the message unbounded.
        self::assertLessThan(300, strlen($failure->message()));
    }

    public function testTheRootIsResolvedThroughTheConfiguredValueFirst(): void
    {
        $root = new TemplateRoot($this->fixtureTemplates());

        self::assertSame($this->fixtureTemplates(), $root->path());
        $sources = $root->resolve('receipt');
        self::assertStringEndsWith('receipt/templates.yml', $sources->template);
        self::assertStringEndsWith('receipt/definitions.yml', (string) $sources->definitions);
        self::assertStringEndsWith('receipt', (string) $sources->assetsDir);
    }

    public function testAnOptionalDefinitionsFileIsAbsentRatherThanEmpty(): void
    {
        $sources = (new TemplateRoot($this->fixtureTemplates()))->resolve('warns');

        self::assertNull($sources->definitions);
    }

    public function testAnExplicitRootBeatsConfigurationWhichBeatsTheEnvironment(): void
    {
        putenv('SHOJIKU_TEMPLATE_ROOT=/from-environment');

        try {
            // The environment supplies it when nothing else does…
            self::assertSame('/from-environment', (new Client())->templateRoot()?->path());
            // …configuration beats the environment…
            Configuration::configure(['templates' => '/configured']);
            self::assertSame('/configured', (new Client())->templateRoot()?->path());
            // …an explicit argument beats both…
            self::assertSame('/explicit', (new Client(templates: '/explicit'))->templateRoot()?->path());
            // …and one flag turns every `SHOJIKU_*` lookup off at once. The
            // binary is passed explicitly for the same reason: with lookups
            // off, `SHOJIKU_BIN` is not read either, and a client cannot be
            // built over an engine it cannot find.
            Configuration::reset();
            self::assertNull((new Client(binary: $this->engineBinary(), env: false))->templateRoot());
        } finally {
            putenv('SHOJIKU_TEMPLATE_ROOT');
        }
    }

    // The SHAPE of the root itself. Everything above constrains the NAME; what a
    // root may look like was never pinned, and the .NET SDK drifted there — its
    // canonical form kept a trailing separator while the parents it compared
    // against did not, so `templates/` could never contain anything. PHP is
    // immune because realpath() drops the separator; these pin that rather than
    // leaving it to the implementation it happens to use.

    /**
     * @return iterable<string, array{string}>
     */
    public static function rootSuffixes(): iterable
    {
        yield 'no separator' => [''];
        yield 'one separator' => ['/'];
        yield 'repeated separators' => ['//'];
    }

    #[DataProvider('rootSuffixes')]
    public function testATrailingSeparatorOnTheRootStillResolves(string $suffix): void
    {
        $result = $this->client(['templates' => $this->fixtureTemplates().$suffix])->generate('receipt', []);

        self::assertTrue($result->success(), (string) $result->failure()?->message());
    }

    public function testARelativeRootResolves(): void
    {
        // chdir is process-global, so it is restored in a finally rather than
        // left for the next test to discover.
        $previous = getcwd();
        self::assertIsString($previous);
        try {
            chdir(dirname($this->fixtureTemplates()));
            $name = basename($this->fixtureTemplates());

            foreach ([$name, $name.'/'] as $relative) {
                $result = $this->client(['templates' => $relative])->generate('receipt', []);

                self::assertTrue($result->success(), $relative.': '.((string) $result->failure()?->message()));
            }
        } finally {
            chdir($previous);
        }
    }

    public function testATrailingSeparatorDoesNotFollowASymlinkOutOfTheRoot(): void
    {
        // Normalizing the root must not loosen containment.
        $this->inTempDir(function (string $dir): void {
            mkdir($dir.'/root');
            mkdir($dir.'/outside');
            file_put_contents($dir.'/outside/templates.yml', "version: 0.1.0\nname: x\n");
            symlink($dir.'/outside', $dir.'/root/escape');

            $failure = $this->client(['templates' => $dir.'/root/'])->generate('escape', [])->failure();

            self::assertNotNull($failure);
            self::assertSame('template_escapes_root', $failure->kind());
        });
    }

    public function testATrailingSeparatorDoesNotAdmitAPrefixSibling(): void
    {
        // A string prefix compare would accept `<root>-evil`; containment is
        // structural. Normalizing the root is what makes that mistake reachable.
        $this->inTempDir(function (string $dir): void {
            mkdir($dir.'/root-evil/receipt', 0o700, true);
            file_put_contents($dir.'/root-evil/receipt/templates.yml', "version: 0.1.0\nname: x\n");
            mkdir($dir.'/root');
            symlink($dir.'/root-evil/receipt', $dir.'/root/receipt');

            $failure = $this->client(['templates' => $dir.'/root/'])->generate('receipt', [])->failure();

            self::assertNotNull($failure);
            self::assertSame('template_escapes_root', $failure->kind());
        });
    }

    private function assertRefused(Result $result, string $kind, string $message, ?string $cause = null): void
    {
        $failure = $result->failure();
        self::assertNotNull($failure);
        self::assertSame([], $result->diagnostics());
        self::assertSame(Step::Generate, $failure->step());
        self::assertSame($kind, $failure->kind());
        self::assertSame($message, $failure->message());
        self::assertSame($cause, $failure->cause()?->kind());
    }
}
