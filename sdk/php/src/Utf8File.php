<?php

declare(strict_types=1);

namespace Shojiku;

/**
 * Proving a file readable and strictly UTF-8, for a file the engine will be
 * handed by path.
 *
 * A block at a time, so a large file costs no more memory than a small one.
 * The check is PCRE's own UTF-8 validation (`/u`), which is part of every PHP
 * build; `mbstring` is an extension this package does not require.
 */
final class Utf8File
{
    private const BLOCK = 65536;

    /**
     * Why the file cannot be used, or null when it can. A failed open or read
     * is the answer, never a PHP warning.
     */
    public static function problem(string $path): ?string
    {
        $handle = @fopen($path, 'rb');
        if ($handle === false) {
            return 'the file could not be opened';
        }

        try {
            return self::scan($handle);
        } finally {
            fclose($handle);
        }
    }

    /**
     * @param resource $handle
     */
    private static function scan($handle): ?string
    {
        $carried = '';
        while (!feof($handle)) {
            $block = @fread($handle, self::BLOCK);
            if ($block === false) {
                return 'the file could not be read';
            }
            $bytes = $carried.$block;
            $whole = self::wholeLength($bytes);
            if (!self::valid(substr($bytes, 0, $whole))) {
                return 'the file is not valid UTF-8';
            }
            $carried = substr($bytes, $whole);
        }

        return $carried === '' ? null : 'the file is not valid UTF-8';
    }

    private static function valid(string $bytes): bool
    {
        return preg_match('//u', $bytes) === 1;
    }

    /**
     * The length of `$bytes` without a sequence that the end of the block cut
     * short: the lead byte is one of the last three, and announces more bytes
     * than are there.
     */
    private static function wholeLength(string $bytes): int
    {
        $length = strlen($bytes);
        for ($back = 1; $back <= min(3, $length); ++$back) {
            $byte = ord($bytes[$length - $back]);
            // A continuation byte (10xxxxxx): the lead is further back.
            if (($byte & 0xC0) === 0x80) {
                continue;
            }
            $announced = match (true) {
                $byte >= 0xF0 => 4,
                $byte >= 0xE0 => 3,
                $byte >= 0xC0 => 2,
                default => 1,
            };

            return $announced > $back ? $length - $back : $length;
        }

        return $length;
    }
}
