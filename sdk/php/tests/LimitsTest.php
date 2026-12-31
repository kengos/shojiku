<?php

declare(strict_types=1);

namespace Shojiku\Tests;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Shojiku\Client;
use Shojiku\Configuration;
use Shojiku\Diagnostic;
use Shojiku\Exception\IncompatibleEngineException;
use Shojiku\Exception\UsageException;
use Shojiku\Result;
use Shojiku\Step;

/**
 * The `limits` setting, driven from the client: what a limit does to a
 * document, which mistakes are refused and by whom, and the command line the
 * engine gets.
 */
final class LimitsTest extends TestCase
{
    use EngineFixtures;
    use StubBinary;

    private const WITH_LIMITS = '{"version":"9.9.9","capabilities":["cli.report","cli.limits"]}';
    private const WITHOUT_LIMITS = '{"version":"0.3.0","capabilities":["cli.report"]}';

    /** Records its arguments, one a line, and answers with an empty success. */
    private const RECORDS = 'printf "%s\n" "$@" > "$(dirname "$0")/argv"'."\n"
        .'printf \'{"ok":true,"diagnostics":{"items":[]}}\' > "$report"';

    // ---- what a limit does to a document ------------------------------------

    public function testALoweredLimitRefusesADocumentTheDefaultAccepts(): void
    {
        self::assertSame(3, $this->pages(3, null)->artifact()?->pageCount());
        self::assertSame(3, $this->pages(3, ['maxPages' => 3])->artifact()?->pageCount());

        $this->assertTooManyPages(2, $this->pages(3, ['maxPages' => 2]));
    }

    public function testARaisedLimitAcceptsADocumentTheDefaultRefuses(): void
    {
        $this->assertTooManyPages(500, $this->pages(501, null));

        self::assertSame(501, $this->pages(501, ['maxPages' => 501])->artifact()?->pageCount());
    }

    public function testALimitHoldsForATemplateOfTheRootToo(): void
    {
        $result = $this->client(['limits' => ['maxTemplateBytes' => 100]])->generate('receipt', []);

        self::assertTrue($result->failed());
        self::assertSame(Step::Generate, $result->failure()?->step());
        // Not a diagnostic: the message itself ends with the key.
        self::assertStringEndsWith(' (`maxTemplateBytes`)', $result->failure()->message());
    }

    public function testClientsWithDifferentLimitsDoNotAffectEachOther(): void
    {
        $two = $this->client(['limits' => ['maxPages' => 2]]);
        $four = $this->client(['limits' => ['maxPages' => 4]]);
        $default = $this->client();

        for ($round = 0; $round < 2; ++$round) {
            $this->assertTooManyPages(2, $two->generateSource($this->template(5)));
            $this->assertTooManyPages(4, $four->generateSource($this->template(5)));
            self::assertSame(5, $default->generateSource($this->template(5))->artifact()?->pageCount());
        }
    }

    // ---- where the setting comes from ---------------------------------------

    public function testConfiguredLimitsHoldForAClientThatNamesNone(): void
    {
        Configuration::configure(['limits' => ['maxPages' => 2]]);

        $this->assertTooManyPages(2, $this->pages(3, null));
    }

    public function testAClientsOwnLimitsReplaceTheConfiguredOnesAsAWhole(): void
    {
        Configuration::configure(['limits' => ['maxPages' => 2]]);

        self::assertTrue($this->pages(3, ['maxListEntries' => 10])->success());
        self::assertTrue($this->pages(3, [])->success());
    }

    // ---- mistakes the engine finds ------------------------------------------

    /**
     * @return array<string, array{array<int|string, int>, string}>
     */
    public static function refusedByTheEngine(): array
    {
        return [
            'an unknown key' => [['maxPagez' => 10], 'unknown limit `maxPagez`'],
            'a key in another spelling' => [['max-pages' => 10], 'unknown limit `max-pages`'],
            'a key of another host' => [['maxRequestBytes' => 10], 'unknown limit `maxRequestBytes`'],
            'no key at all' => [[10], 'unknown limit `0`'],
            'an empty key' => [['' => 10], 'unknown limit ``'],
            'a key of 1,000 bytes' => [
                [str_repeat('k', 1000) => 10],
                'unknown limit `'.str_repeat('k', 80).'…`',
            ],
            'zero' => [['maxPages' => 0], 'the limit `maxPages` is 0; it must be from 1 to 4294967294'],
            'one past the largest value' => [
                ['maxPages' => 4_294_967_295],
                'the limit `maxPages` is 4294967295; it must be from 1 to 4294967294',
            ],
            'a depth over its default' => [
                ['maxInputDepth' => 121],
                'the limit `maxInputDepth` is 121; it must be from 1 to 120',
            ],
            'a negative number' => [['maxPages' => -1], 'the limit `maxPages` must be a whole number'],
            'every mistake, in the order given' => [
                ['maxPagez' => 1, 'maxPages' => 0, 'a' => 1, 'maxListEntries' => 0],
                'unknown limit `maxPagez`; the limit `maxPages` is 0; it must be from 1 to 4294967294; '
                    .'unknown limit `a`; the limit `maxListEntries` is 0; it must be from 1 to 4294967295',
            ],
        ];
    }

    /**
     * @param array<int|string, int> $limits
     */
    #[DataProvider('refusedByTheEngine')]
    public function testAMistakeTheEngineFindsIsAUsageError(array $limits, string $message): void
    {
        $client = $this->client(['limits' => $limits]);

        self::assertRefused(
            'the engine refused the call: '.$message,
            static fn () => $client->generate('receipt', []),
        );
    }

    /**
     * @return array<string, array{string}>
     */
    public static function keysThatLookLikeArguments(): array
    {
        return [
            'a flag' => ['--output'],
            'a short flag' => ['-h'],
            'the end of the flags' => ['--'],
            'a flag after a space' => ['maxPages --output'],
            'a flag after a line break' => ["maxPages\n--output"],
        ];
    }

    #[DataProvider('keysThatLookLikeArguments')]
    public function testAKeyIsNeverReadAsAnotherArgument(string $key): void
    {
        $client = $this->client(['limits' => [$key => 10]]);

        $quoted = str_replace("\n", '', $key);
        self::assertRefused(
            "the engine refused the call: unknown limit `{$quoted}`",
            static fn () => $client->generate('receipt', []),
        );
    }

    // ---- mistakes found before any process starts ---------------------------

    /**
     * @return array<string, array{mixed, string}>
     */
    public static function refusedHere(): array
    {
        $whole = 'the limit `maxPages` must be a whole number';

        return [
            'a string of digits' => [['maxPages' => '10'], $whole],
            'true' => [['maxPages' => true], $whole],
            'false' => [['maxPages' => false], $whole],
            'null' => [['maxPages' => null], $whole],
            'a float' => [['maxPages' => 10.0], $whole],
            'a list' => [['maxPages' => [10]], $whole],
            // What a command line could not carry as it was given.
            'a key with an equals sign' => [['maxPages=1' => 10], 'unknown limit `maxPages=1`'],
            'a key with a null byte' => [["maxPages\0" => 10], 'unknown limit `maxPages`'],
            'a key that is not UTF-8' => [["max\xff" => 10], "unknown limit `max\xff`"],
            'a key of 1,001 bytes' => [
                [str_repeat('k', 1001) => 10],
                'unknown limit `'.str_repeat('k', 80).'`',
            ],
            'a key of 501 characters in 1,002 bytes' => [
                [str_repeat('é', 501) => 10],
                'unknown limit `'.str_repeat('é', 80).'`',
            ],
            'every mistake, in the order given' => [
                ['maxListEntries' => '5', 'a=b' => 1, 'maxPages' => 1.5],
                'the limit `maxListEntries` must be a whole number; unknown limit `a=b`; '.$whole,
            ],
            'a long key' => [[str_repeat('k', 100) => '1'], sprintf(
                'the limit `%s` must be a whole number',
                str_repeat('k', 80),
            )],
        ];
    }

    #[DataProvider('refusedHere')]
    public function testAMistakeSeenWithoutTheEngineIsRefusedWhereTheClientIsBuilt(mixed $limits, string $message): void
    {
        // An engine that is not there would be a BinaryNotFoundException.
        self::assertRefused(
            $message,
            fn () => $this->client(['limits' => $limits, 'binary' => '/no/such/engine']),
        );
    }

    public function testTheSameMistakesAreRefusedByConfigure(): void
    {
        self::assertRefused(
            'the limit `maxPages` must be a whole number',
            static fn () => Configuration::configure(['limits' => ['maxPages' => '10']]),
        );
    }

    public function testLimitsThatAreNotAnArrayAreRefused(): void
    {
        self::assertRefused(
            '`limits` takes a map of key to whole number',
            static fn () => Configuration::configure(['limits' => 1000]),
        );
    }

    // ---- the command line ---------------------------------------------------

    public function testAnUnsetLimitAddsNothingToTheCommandLine(): void
    {
        foreach ([null, []] as $limits) {
            self::assertSame([
                'render',
                '--templates', $this->fixtureTemplates().'/receipt/templates.yml',
                '--params', '{workspace}/params.json',
                '--definitions', $this->fixtureTemplates().'/receipt/definitions.yml',
                '--assets-dir', $this->fixtureTemplates().'/receipt',
                '--output', '-',
                '--report', '{workspace}/report-1.json',
            ], $this->commandLine($limits, self::WITHOUT_LIMITS));
        }
    }

    public function testEachLimitIsOneArgumentInTheOrderGiven(): void
    {
        $limits = ['maxPages' => 1000, 'maxCellImages' => 5, 'maxListEntries' => 5000];

        self::assertSame([
            'render',
            '--templates', $this->fixtureTemplates().'/receipt/templates.yml',
            '--params', '{workspace}/params.json',
            '--definitions', $this->fixtureTemplates().'/receipt/definitions.yml',
            '--assets-dir', $this->fixtureTemplates().'/receipt',
            '--limit=maxPages=1000',
            '--limit=maxCellImages=5',
            '--limit=maxListEntries=5000',
            '--output', '-',
            '--report', '{workspace}/report-1.json',
        ], $this->commandLine($limits, self::WITH_LIMITS));
    }

    // ---- an engine that does not know limits --------------------------------

    public function testAnEngineWithoutLimitsIsRefusedBeforeItRuns(): void
    {
        $this->inTempDir(function (string $dir): void {
            $stub = $this->stubBinary($dir, self::RECORDS, self::WITHOUT_LIMITS);
            $client = $this->client(['binary' => $stub, 'limits' => ['maxPages' => 1000]]);

            try {
                $client->generate('receipt', []);
                self::fail('the engine was not refused');
            } catch (IncompatibleEngineException $e) {
                self::assertSame(
                    sprintf(
                        '`%s` does not advertise `cli.limits`, so it cannot run with the limits this client sets. '
                        .'Install an engine from this release or newer.',
                        substr($stub, 0, 80),
                    ),
                    $e->getMessage(),
                );
            }
            self::assertFileDoesNotExist($dir.'/argv');
        });
    }

    // ---- helpers ------------------------------------------------------------

    /**
     * The whole message, which `expectExceptionMessage` would not compare.
     *
     * @param callable(): mixed $call
     */
    private static function assertRefused(string $message, callable $call): void
    {
        try {
            $call();
        } catch (UsageException $e) {
            self::assertSame($message, $e->getMessage());

            return;
        }
        self::fail('nothing was refused');
    }

    /**
     * A template of `$count` pages: each item is as tall as a page.
     */
    private function template(int $count): string
    {
        return "version: 0.1.0\npage: { margin: 0 }\nsections:\n  body:\n    type: flow\n"
            ."    box: { x: 0, y: 0, w: 400, h: 30 }\n    items:\n"
            .str_repeat("      - { type: text, text: x, box: { h: 25 } }\n", $count);
    }

    /**
     * @param array<string, int>|null $limits
     */
    private function pages(int $count, ?array $limits): Result
    {
        return $this->client(['limits' => $limits])->generateSource($this->template($count));
    }

    private function assertTooManyPages(int $max, Result $result): void
    {
        self::assertTrue($result->failed());
        self::assertNull($result->artifact());
        self::assertSame(
            // The engine writes every number of `args` with a fraction.
            [['page_overflow', ['max' => (float) $max, 'setting' => 'maxPages']]],
            array_map(static fn (Diagnostic $d) => [$d->code(), $d->args()], $result->errors()),
        );
    }

    /**
     * What the engine is started with for one render of `receipt`, with the
     * call's own directory written as `{workspace}`.
     *
     * @param array<string, int>|null $limits
     *
     * @return list<string>
     */
    private function commandLine(?array $limits, string $capabilities): array
    {
        return $this->inTempDir(function (string $dir) use ($limits, $capabilities): array {
            $client = new Client(
                templates: $this->fixtureTemplates(),
                binary: $this->stubBinary($dir, self::RECORDS, $capabilities),
                env: false,
                limits: $limits,
            );
            self::assertTrue($client->generate('receipt', [])->success());
            $argv = file($dir.'/argv', FILE_IGNORE_NEW_LINES) ?: [];
            $workspace = dirname($argv[4] ?? '');

            return array_map(static fn (string $arg) => str_replace($workspace, '{workspace}', $arg), $argv);
        });
    }
}
