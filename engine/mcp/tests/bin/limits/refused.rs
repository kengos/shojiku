//! A wrong limit: the server does not start, and says what to correct.

use super::*;

/// The flags, and the first line on stderr.
const WRONG: [(&[&str], &str); 12] = [
    (
        &["--max-pages=0"],
        "error: the limit `maxPages` is 0; it must be from 1 to 4294967294",
    ),
    (
        &["--max-pages=4294967295"],
        "error: the limit `maxPages` is 4294967295; it must be from 1 to 4294967294",
    ),
    (
        &["--max-input-depth", "121"],
        "error: the limit `maxInputDepth` is 121; it must be from 1 to 120",
    ),
    (
        &["--max-inline-bytes=0"],
        "error: the limit `maxInlineBytes` is 0; it must be from 1 to 4294967295",
    ),
    (
        &["--max-line-bytes=4294967296"],
        "error: the limit `maxLineBytes` is 4294967296; it must be from 1 to 4294967295",
    ),
    (
        &["--max-line-bytes=9", "--max-line-bytes=9"],
        "error: the limit `maxLineBytes` is given twice",
    ),
    // Every mistake, in the order given, the engine's and the server's.
    (
        &[
            "--max-line-bytes=0",
            "--max-pages=0",
            "--max-svg-nodes=1",
            "--max-svg-nodes=2",
        ],
        "error: the limit `maxLineBytes` is 0; it must be from 1 to 4294967295; \
         the limit `maxPages` is 0; it must be from 1 to 4294967294; \
         the limit `maxSvgNodes` is given twice",
    ),
    (
        &["--max-pages=many"],
        "error: invalid value 'many' for '--max-pages <N>': invalid digit found in string",
    ),
    (
        &["--max-inline-bytes=-1"],
        "error: invalid value '-1' for '--max-inline-bytes <N>': invalid digit found in string",
    ),
    // One past the largest number of 64 bits.
    (
        &["--max-pages=18446744073709551616"],
        "error: invalid value '18446744073709551616' for '--max-pages <N>': \
         number too large to fit in target type",
    ),
    (
        &["--max-pagez=1"],
        "error: unexpected argument '--max-pagez' found",
    ),
    // `--limit` is the command line's, for a program that builds one.
    (
        &["--limit=maxPages=1"],
        "error: unexpected argument '--limit' found",
    ),
];

#[test]
fn a_server_with_a_wrong_limit_does_not_start() {
    let ping = json!({ "jsonrpc": "2.0", "id": 1, "method": "ping" }).to_string();
    for (flags, expected) in WRONG {
        let out = server(flags, std::slice::from_ref(&ping));
        let stderr = String::from_utf8(out.stderr).expect("utf-8");
        assert_eq!(stderr.lines().next(), Some(expected), "{flags:?}");
        assert_eq!(out.status.code(), Some(2), "{flags:?}");
        assert!(out.stdout.is_empty(), "{flags:?}");
    }
}

#[test]
fn a_refusal_ends_as_any_other_wrong_flag_does() {
    let out = server(&["--max-pages=0"], &[]);
    assert_eq!(
        String::from_utf8(out.stderr).expect("utf-8"),
        "error: the limit `maxPages` is 0; it must be from 1 to 4294967294\n\n\
         Usage: shojiku-mcp [OPTIONS]\n\n\
         For more information, try '--help'.\n"
    );
}
