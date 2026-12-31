//! Which commands take a limit, and what they say of it.

use super::*;

const HEADING: &str =
    "Limits (a whole number, 1 or more; an error calls `--max-pages` `maxPages`):\n";

/// The limits in the output of `<command> --help`: the words after their
/// heading, one space between them. How clap breaks the lines follows the
/// other flags of the command.
fn section(command: &str) -> String {
    let out = shojiku(&[command, "--help"]);
    assert_eq!(out.status.code(), Some(0), "{command}");
    let text = String::from_utf8(out.stdout).expect("utf-8");
    let (_, after) = text
        .split_once(HEADING)
        .unwrap_or_else(|| panic!("{command} has no limits:\n{text}"));
    after.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[test]
fn every_command_that_reads_a_document_lists_the_same_limits() {
    let first = section(COMMANDS[0]);
    let words: Vec<&str> = first.split(' ').collect();
    let flags: Vec<&str> = words
        .windows(2)
        .filter(|pair| pair[1] == "<N>")
        .map(|pair| pair[0])
        .collect();
    assert_eq!(flags, LIMITS.map(|(flag, _, _)| flag));
    for command in COMMANDS {
        assert_eq!(section(command), first, "{command}");
    }
}

#[test]
fn the_help_of_a_limit_has_its_default_and_its_largest_value() {
    let limits = section("render");
    for entry in [
        "--max-pages <N> The most pages one document may have. Default 500, at most 4294967294 --",
        "--max-input-depth <N> The most lists and mappings, one inside the other, a template, \
         definitions or params may nest. It can only be lowered. Default 120, at most 120 --",
        "--limit <KEY=VALUE> Set the limit KEY to VALUE (repeatable): `--limit maxPages=1000` \
         is `--max-pages=1000`. The keys are in `shojiku capabilities`, under `limits`. Every \
         command that reads a document takes every limit, and one the command does not use \
         changes nothing",
    ] {
        assert!(limits.contains(entry), "{entry}\n---\n{limits}");
    }
}

/// `-h` is for the flags most calls need. It has `--limit`, and names `--help`.
#[test]
fn the_short_help_has_only_the_flag_that_names_a_key() {
    for command in COMMANDS {
        let out = shojiku(&[command, "-h"]);
        assert_eq!(out.status.code(), Some(0), "{command}");
        let text = String::from_utf8(out.stdout).expect("utf-8");
        let (_, limits) = text.split_once(HEADING).expect("the heading");
        assert!(limits.trim_start().starts_with("--limit <KEY=VALUE>"));
        assert!(!text.contains("<N>"), "{command}\n{text}");
        assert!(text.contains("see more with '--help'"), "{command}\n{text}");
    }
}

/// Also a limit the command has no use for, such as the pages of a document
/// that is only validated.
#[test]
fn every_command_takes_every_limit_in_both_forms() {
    let document = Document::new("every-limit");
    let flags = LIMITS.map(|(flag, _, value)| format!("{flag}={value}"));
    let pairs = LIMITS.map(|(_, key, value)| format!("--limit={key}={value}"));
    for command in COMMANDS {
        for given in [&flags, &pairs] {
            document.passes(command, &given.each_ref().map(String::as_str));
        }
    }
}

#[test]
fn a_command_that_reads_no_document_takes_no_limit() {
    for command in [
        &["capabilities"][..],
        &["font", "add"],
        &["sign"],
        &["sign-prepare"],
        &["sign-complete"],
        &["verify"],
    ] {
        for flag in ["--max-pages=1", "--limit=maxPages=1"] {
            let out = shojiku(&[command, &[flag]].concat());
            assert_eq!(out.status.code(), Some(2), "{command:?} {flag}");
            assert!(stderr(&out).contains("unexpected argument"), "{command:?}");
        }
    }
}

/// `capabilities` is where a program learns that the command takes them.
#[test]
fn capabilities_says_that_the_command_line_takes_every_limit() {
    let out = shojiku(&["capabilities"]);
    let printed: serde_json::Value = serde_json::from_slice(&out.stdout).expect("JSON");
    let keys = printed["capabilities"].as_array().expect("keys");
    assert!(keys.iter().any(|key| key == "cli.limits"));
    let limits = printed["limits"].as_array().expect("limits");
    let of_the_cli: Vec<(&str, u64)> = limits
        .iter()
        .filter(|limit| {
            let hosts = limit["hosts"].as_array().expect("hosts");
            hosts.iter().any(|host| host == "cli")
        })
        .map(|limit| {
            let key = limit["key"].as_str().expect("key");
            (key, limit["default"].as_u64().expect("default"))
        })
        .collect();
    assert_eq!(of_the_cli, LIMITS.map(|(_, key, default)| (key, default)));
}
