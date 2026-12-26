<?php

declare(strict_types=1);

namespace Shojiku\Tests;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Shojiku\Utf8File;

/**
 * Proving a file readable and strictly UTF-8, a block at a time: the block
 * edges are where a check in pieces can go wrong, so they are driven here on
 * the class itself.
 */
final class Utf8FileTest extends TestCase
{
    use EngineFixtures;

    private const BLOCK = 65536;

    /**
     * @return iterable<string, array{string}>
     */
    public static function valid(): iterable
    {
        yield 'empty' => [''];
        yield 'a byte order mark' => ["\xef\xbb\xbfa"];
        foreach (['é', 'ก', '名', '𠮷'] as $character) {
            for ($before = 1; $before <= strlen($character); ++$before) {
                yield sprintf('%s cut %d before the edge', $character, $before) => [
                    str_repeat('a', self::BLOCK - $before).$character.'z',
                ];
                yield sprintf('%s ending %d before the edge', $character, $before) => [
                    str_repeat('a', self::BLOCK - $before).$character,
                ];
            }
        }
        yield 'several blocks' => [str_repeat('名', 100000)];
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function invalid(): iterable
    {
        yield 'a lone continuation byte' => ["a\x80"];
        yield 'an overlong form' => ["\xc0\xaf"];
        yield 'a surrogate' => ["\xed\xa0\x80"];
        yield 'above U+10FFFF' => ["\xf4\x90\x80\x80"];
        yield 'cut off at the end' => ["abc\xe5\x90"];
        yield 'a lead byte alone' => ["\xe5"];
        yield 'bad in a later block' => [str_repeat('a', 2 * self::BLOCK)."\xff"];
        yield 'bad in an earlier block' => ["\xff".str_repeat('a', 2 * self::BLOCK)];
        yield 'cut off at a block edge' => [str_repeat('a', self::BLOCK - 1)."\xe5"];
        yield 'broken across a block edge' => [str_repeat('a', self::BLOCK - 1)."\xe5abc"];
    }

    #[DataProvider('valid')]
    public function testAcceptsUtf8(string $content): void
    {
        self::assertNull($this->check($content));
    }

    #[DataProvider('invalid')]
    public function testRefusesWhatIsNotUtf8(string $content): void
    {
        self::assertSame('the file is not valid UTF-8', $this->check($content));
    }

    public function testAFileThatCannotBeOpenedIsAReasonRatherThanAWarning(): void
    {
        self::assertSame('the file could not be opened', Utf8File::problem('/nonexistent'));
    }

    /**
     * A regular file whose read fails: the gate runs as root, so permission
     * bits cannot make one.
     */
    public function testAReadThatFailsIsAReasonRatherThanAWarning(): void
    {
        self::assertSame('the file could not be read', Utf8File::problem('/proc/self/mem'));
    }

    private function check(string $content): ?string
    {
        return $this->inTempDir(function (string $dir) use ($content): ?string {
            file_put_contents($dir.'/file', $content);

            return Utf8File::problem($dir.'/file');
        });
    }
}
