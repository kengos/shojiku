<?php

declare(strict_types=1);

namespace Shojiku;

/**
 * Which names are one plain file-system segment on EVERY platform.
 *
 * A calculation and nothing else: a name goes in, and the explanation of why
 * it is refused — or null — comes out. What a refusal MEANS belongs to the
 * caller, and so does the check for a blank name.
 *
 * **The rules are the union across platforms, not the host's.** Windows is a
 * first-class target (it is what the .NET SDK's market runs on), so a
 * backslash is a separator, `C:name` is drive-relative, `\\host\share` is a
 * UNC path and `CON`/`NUL` are reserved devices — every one of them refused on
 * EVERY platform. A name that is valid on one machine is valid on all of
 * them, which is the only way the same application deploys to both.
 */
final class NameRules
{
    /**
     * Reserved DOS device names. Windows resolves these no matter what
     * directory you are in and no matter what extension you append.
     */
    public const DEVICES = [
        'CON', 'PRN', 'AUX', 'NUL',
        'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9',
        'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9',
    ];

    /**
     * Each rule, and what a caller is told when it fires.
     */
    private const RULES = [
        'separator' => 'a name is one segment, so `/` and `\\` are never part of it '
            .'(which is also what makes `..` traversal impossible)',
        'control' => 'it contains a control character',
        'driveRelative' => 'it is drive-relative, which Windows resolves against '
            .'that drive\'s current directory',
        'device' => 'it is a reserved device name on Windows',
    ];

    /**
     * Why `$name` is refused, or null when no rule refuses it.
     */
    public static function refusal(string $name): ?string
    {
        foreach (self::RULES as $rule => $why) {
            if (self::breaks($rule, $name)) {
                return $why;
            }
        }

        return null;
    }

    private static function breaks(string $rule, string $name): bool
    {
        return match ($rule) {
            'separator' => preg_match('#[/\\\\]#', $name) === 1,
            'control' => preg_match('/[\x00-\x1f\x7f]/', $name) === 1,
            'driveRelative' => preg_match('/\A[A-Za-z]:/', $name) === 1,
            default => self::device($name),
        };
    }

    /**
     * Trailing dots and spaces are STRIPPED by Windows before it resolves a
     * name, so `CON.` and `"CON "` are the CON device just as `CON` is.
     * Without that strip they slip past this rule and are refused later, by
     * the file system — still refused, but with a message about a missing
     * file rather than about a reserved name.
     */
    private static function device(string $name): bool
    {
        $stem = explode('.', $name)[0];
        $stem = rtrim($stem, ". \t\n\r\0\x0b");

        return in_array(strtoupper($stem), self::DEVICES, true);
    }
}
