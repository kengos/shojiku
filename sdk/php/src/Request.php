<?php

declare(strict_types=1);

namespace Shojiku;

use Shojiku\Exception\UsageException;

/**
 * The one place a call's arguments are assembled.
 *
 * The reference gem builds a JSON envelope here because its transport takes
 * one; this transport takes an argument VECTOR, so that is what this builds —
 * same position in the package, same job (nothing else in the codebase knows
 * the engine's flag names), different wire.
 *
 * Every element is passed to the child literally: `proc_open` receives an
 * array, so a value carrying spaces, quotes, `$(…)` or a newline is one
 * argument containing those characters and nothing interprets it.
 */
final class Request
{
    /**
     * @param list<string> $fontDirs
     * @param list<string> $localeDirs
     * @param array<int|string, int> $limits
     *
     * @return list<string>
     */
    public static function render(
        Sources $sources,
        string $paramsPath,
        ?string $lang,
        array $fontDirs,
        array $localeDirs,
        array $limits,
    ): array {
        $argv = ['render', '--templates', $sources->template, '--params', $paramsPath];
        if ($sources->definitions !== null) {
            $argv[] = '--definitions';
            $argv[] = $sources->definitions;
        }
        if ($sources->assetsDir !== null) {
            $argv[] = '--assets-dir';
            $argv[] = $sources->assetsDir;
        }
        if ($lang !== null) {
            $argv[] = '--lang';
            $argv[] = $lang;
        }
        foreach ($fontDirs as $dir) {
            $argv[] = '--font-dir';
            $argv[] = $dir;
        }
        foreach ($localeDirs as $dir) {
            $argv[] = '--locale-dir';
            $argv[] = $dir;
        }
        foreach ($limits as $key => $value) {
            // One argument, so that a key which looks like a flag is still
            // only a key the engine does not know. And `--limit` rather than
            // the flag of each limit: a wrong key there gets no report.
            $argv[] = sprintf('--limit=%s=%d', $key, $value);
        }
        // `-` is the CLI's spelling of stdout, and it is what keeps a
        // rendered document out of the filesystem entirely.
        $argv[] = '--output';
        $argv[] = '-';

        return $argv;
    }

    /**
     * @return list<string>
     */
    public static function sign(
        string $pdfPath,
        string $keyPath,
        string $certPath,
        ?string $passphraseVariable,
    ): array {
        $argv = [
            'sign',
            '--input', $pdfPath,
            '--key', $keyPath,
            '--cert', $certPath,
            '--output', '-',
        ];
        if ($passphraseVariable !== null) {
            // The NAME of a variable, never the passphrase: `argv` is
            // readable by other processes on most systems and lands in shell
            // history, which is why the CLI offers no flag that takes one.
            $argv[] = '--passphrase-env';
            $argv[] = $passphraseVariable;
        }

        return $argv;
    }

    /**
     * Asks what a signature must cover. No key crosses: the two external
     * verbs take a certificate and an algorithm and nothing else.
     *
     * @return list<string>
     */
    public static function signPrepare(string $pdfPath, string $certPath, string $algorithm): array
    {
        return [
            'sign-prepare',
            '--input', $pdfPath,
            '--cert', $certPath,
            '--algorithm', $algorithm,
        ];
    }

    /**
     * Writes a signature produced elsewhere into the document — the same
     * input, certificate and algorithm the prepare half was given.
     *
     * @return list<string>
     */
    public static function signComplete(
        string $pdfPath,
        string $certPath,
        string $algorithm,
        string $signaturePath,
    ): array {
        return [
            'sign-complete',
            '--input', $pdfPath,
            '--cert', $certPath,
            '--algorithm', $algorithm,
            '--signature', $signaturePath,
            '--output', '-',
        ];
    }

    /**
     * @param list<string> $anchorPaths
     *
     * @return list<string>
     */
    public static function verify(string $pdfPath, array $anchorPaths): array
    {
        $argv = ['verify', '--input', $pdfPath];
        foreach ($anchorPaths as $anchor) {
            $argv[] = '--anchor';
            $argv[] = $anchor;
        }

        return $argv;
    }

    /**
     * Params as the source text the engine will parse.
     *
     * A string is the caller's own source text, passed through VERBATIM: the
     * engine parses JSON or YAML (YAML is a superset), so re-encoding it here
     * would only be a chance to change it. Anything else is serialized as
     * JSON.
     *
     * There is deliberately no per-format method family — format dispatch is
     * the engine's, and an SDK that offered `generateYaml` would be claiming
     * a distinction the engine does not make.
     *
     * @throws UsageException when the value cannot be serialized as UTF-8 JSON
     */
    public static function params(mixed $params): string
    {
        if (is_string($params)) {
            return $params;
        }

        try {
            return json_encode($params, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        } catch (\JsonException $e) {
            throw new UsageException('params could not be serialized as UTF-8 JSON: '.$e->getMessage());
        }
    }
}
