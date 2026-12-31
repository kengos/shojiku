<?php

declare(strict_types=1);

namespace Shojiku;

use Shojiku\Exception\UsageException;

/**
 * The limits an application sets, checked as far as a command line needs.
 *
 * Which keys there are and which values each takes is the engine's to say, so
 * this package holds no list of them and a new limit needs no new release of
 * it. What is checked here is what a command line would change on the way: it
 * carries text, so `"10"` and `10` look alike there and `true` becomes `1`,
 * and it cannot carry every key. The words are the engine's, except that a long
 * key is cut without a mark.
 */
final class Limits
{
    /**
     * The longest key handed to the engine, in bytes. A system limits the
     * length of an argument, and a process given a longer one does not start,
     * which would read as an engine that is not there. No key comes near this.
     */
    private const KEY_LIMIT = 1000;

    /**
     * The limits as they were given.
     *
     * @param array<mixed> $given
     *
     * @return array<int|string, int> a key such as `7` is an integer in PHP
     *
     * @throws UsageException with every mistake, in the order given
     */
    public static function checked(array $given): array
    {
        $limits = [];
        $mistakes = [];
        foreach ($given as $key => $value) {
            if (!self::carried((string) $key)) {
                $mistakes[] = sprintf('unknown limit `%s`', Text::bounded((string) $key));
            } elseif (!is_int($value)) {
                $mistakes[] = sprintf('the limit `%s` must be a whole number', Text::bounded((string) $key));
            } else {
                $limits[$key] = $value;
            }
        }
        if ($mistakes !== []) {
            throw new UsageException(Text::bounded(implode('; ', $mistakes), Text::MESSAGE_LIMIT));
        }

        return $limits;
    }

    /**
     * Whether `KEY=VALUE` on a command line can name this key: the key ends at
     * the first `=`, an argument ends at a null byte and has a longest length,
     * and the engine reads UTF-8.
     */
    private static function carried(string $key): bool
    {
        return strlen($key) <= self::KEY_LIMIT && preg_match('/\A[^=\x00]*+\z/u', $key) === 1;
    }
}
