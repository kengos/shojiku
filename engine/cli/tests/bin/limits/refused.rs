//! A wrong limit is a mistake in the call: it is refused before any file is
//! read, with what to correct, by every command that takes limits.

use super::*;

/// The flags, and all that stderr then holds.
const WRONG: [(&[&str], &str); 19] = [
    (&["--limit", "maxPagez=10"], "unknown limit `maxPagez`"),
    (&["--limit", "max-pages=10"], "unknown limit `max-pages`"),
    (&["--limit", "=10"], "unknown limit ``"),
    // The MCP server's and the C ABI's own.
    (
        &["--limit", "maxInlineBytes=10", "--limit=maxRequestBytes=10"],
        "unknown limit `maxInlineBytes`; unknown limit `maxRequestBytes`",
    ),
    (
        &["--max-pages=0"],
        "the limit `maxPages` is 0; it must be from 1 to 4294967294",
    ),
    (
        &["--limit", "maxPages=0"],
        "the limit `maxPages` is 0; it must be from 1 to 4294967294",
    ),
    (
        &["--max-pages", "4294967295"],
        "the limit `maxPages` is 4294967295; it must be from 1 to 4294967294",
    ),
    (
        &["--max-input-depth=121"],
        "the limit `maxInputDepth` is 121; it must be from 1 to 120",
    ),
    (
        &["--limit=maxSchemaDepth=65"],
        "the limit `maxSchemaDepth` is 65; it must be from 1 to 64",
    ),
    (
        &["--limit", "maxPages=ten"],
        "the limit `maxPages` must be a whole number",
    ),
    (
        &["--limit", "maxPages=1.5"],
        "the limit `maxPages` must be a whole number",
    ),
    (
        &["--limit", "maxPages=-1"],
        "the limit `maxPages` must be a whole number",
    ),
    (
        &["--limit", "maxPages="],
        "the limit `maxPages` must be a whole number",
    ),
    (
        &["--limit", "maxPages=1=2"],
        "the limit `maxPages` must be a whole number",
    ),
    (
        // One past the largest number of 64 bits.
        &["--limit", "maxPages=18446744073709551616"],
        "the limit `maxPages` must be a whole number",
    ),
    (
        &["--max-pages=1", "--limit", "maxPages=1"],
        "the limit `maxPages` is given twice",
    ),
    (
        &["--limit", "maxPages=1", "--max-pages=2"],
        "the limit `maxPages` is given twice",
    ),
    (
        &["--max-pages=1", "--max-pages=1"],
        "the limit `maxPages` is given twice",
    ),
    // Every mistake, in the order given.
    (
        &[
            "--limit=b=1",
            "--max-pages=0",
            "--limit=a=1",
            "--max-list-entries=0",
            "--limit=maxPages=5",
        ],
        "unknown limit `b`; the limit `maxPages` is 0; it must be from 1 to 4294967294; \
         unknown limit `a`; the limit `maxListEntries` is 0; it must be from 1 to 4294967295; \
         the limit `maxPages` is given twice",
    ),
];

#[test]
fn every_command_refuses_a_wrong_limit_before_it_reads_a_file() {
    let document = Document::new("refused");
    std::fs::remove_file(document.dir.join("templates.yml")).expect("remove");
    for (flags, message) in WRONG {
        for command in COMMANDS {
            let out = document.run(command, flags);
            let expected = format!("shojiku: {message}\n");
            assert_eq!(stderr(&out), expected, "{command} {flags:?}");
            assert_eq!(out.status.code(), Some(1), "{command} {flags:?}");
            assert!(out.stdout.is_empty(), "{command} {flags:?}");
        }
    }
}

#[test]
fn a_report_says_that_the_caller_gave_a_wrong_limit() {
    let document = Document::new("refused-report");
    let report = document.arg("report.json");
    for flags in [
        &["--limit", "maxPagez=10", "--limit", "maxPages=x"][..],
        &["--limit", "maxPagez=10", "--limit", "maxPages=-0"],
    ] {
        let flags = [flags, &["--report", &report]].concat();
        let out = document.run("render", &flags);
        assert_eq!(out.status.code(), Some(1));
        assert!(out.stdout.is_empty());
        assert_eq!(
            read_json(&report),
            serde_json::json!({
                "ok": false,
                "diagnostics": { "items": [] },
                "failure": {
                    "class": "usage",
                    "step": "render",
                    "kind": "invalid_limit",
                    "message": "unknown limit `maxPagez`; \
                                the limit `maxPages` must be a whole number",
                },
            })
        );
    }
}

/// A key is quoted without its control characters, and not whole when it is
/// long.
#[test]
fn a_key_is_quoted_short_and_clean() {
    let document = Document::new("refused-echo");
    let given = format!("\u{1b}[2J{}=1", "k".repeat(300));
    let expected = format!("shojiku: unknown limit `[2J{}…`\n", "k".repeat(77));
    document.fails("inspect", &["--limit", &given], &expected);
}

/// The line on stderr and the message of the report are cut at 400 characters.
#[test]
fn many_mistakes_are_cut_at_400_characters() {
    let document = Document::new("refused-many");
    let report = document.arg("report.json");
    let mut flags = vec!["--limit=maxPagez=1"; 20];
    flags.extend(["--report", &report]);
    let out = document.run("render", &flags);
    let twice = "the limit `maxPagez` is given twice; ".repeat(10);
    let expected = format!("unknown limit `maxPagez`; {twice}the ");
    assert_eq!(expected.len(), 400);
    assert_eq!(stderr(&out), format!("shojiku: {expected}\n"));
    assert_eq!(read_json(&report)["failure"]["message"], expected);
}

/// What is not a flag at all, or has no number of 64 bits in it, is a mistake
/// of the command line like any other: exit code 2, and no report.
#[test]
fn a_wrong_flag_is_refused_as_any_other_flag_is() {
    let document = Document::new("refused-flag");
    let report = document.arg("report.json");
    for (flag, message) in [
        (
            "--max-pagez=10",
            "error: unexpected argument '--max-pagez' found\n",
        ),
        (
            "--max-pages=x",
            "error: invalid value 'x' for '--max-pages <N>': invalid digit found in string\n",
        ),
        (
            "--max-pages=-1",
            "error: invalid value '-1' for '--max-pages <N>': invalid digit found in string\n",
        ),
        (
            // One past the largest number of 64 bits.
            "--max-pages=18446744073709551616",
            "error: invalid value '18446744073709551616' for '--max-pages <N>': \
             number too large to fit in target type\n",
        ),
        (
            "--limit=maxPages",
            "error: invalid value 'maxPages' for '--limit <KEY=VALUE>': \
             it is KEY=VALUE, such as maxPages=1000\n",
        ),
    ] {
        let out = document.run("render", &["--report", &report, flag]);
        assert_eq!(out.status.code(), Some(2), "{flag}");
        assert!(stderr(&out).starts_with(message), "{}", stderr(&out));
        assert!(!Path::new(&report).exists(), "{flag}");
    }
}
