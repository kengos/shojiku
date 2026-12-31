//! The pairs read from the flags: their order, and what a second command
//! line does to them. What the binary does with them is in
//! `tests/bin/limits`.

use super::*;
use crate::{Cli, Command as Verb};
use clap::Parser;

/// The pairs of `validate` with these flags.
fn pairs(flags: &[&str]) -> Vec<(String, Value)> {
    let line = ["shojiku", "validate", "--templates", "t.yml"];
    let cli = Cli::try_parse_from(line.iter().chain(flags)).expect("the flags parse");
    let Verb::Validate(args) = cli.command else { panic!("expected validate") };
    args.limits.pairs
}

fn pair_of(key: &str, value: impl Into<Value>) -> (String, Value) {
    (key.to_string(), value.into())
}

#[test]
fn the_pairs_are_in_the_order_of_the_command_line() {
    assert_eq!(pairs(&[]), []);
    assert_eq!(
        pairs(&[
            "--limit=maxListEntries=3",
            "--max-preview-pixels",
            "4",
            "--limit",
            "b=x",
            "--max-pages=1",
            "--max-preview-pixels=5",
        ]),
        [
            pair_of("maxListEntries", 3),
            pair_of("maxPreviewPixels", 4),
            pair_of("b", "x"),
            pair_of("maxPages", 1),
            pair_of("maxPreviewPixels", 5),
        ]
    );
}

#[test]
fn a_second_command_line_replaces_the_limits_only_when_it_has_some() {
    let matches = |flags: &[&str]| {
        let command = LimitArgs::augment_args_for_update(Command::new("shojiku"));
        command.get_matches_from(["shojiku"].iter().chain(flags))
    };
    let mut limits = LimitArgs::default();
    let first = matches(&["--max-pages=1", "--max-svg-nodes=2"]);
    limits.update_from_arg_matches(&first).expect("two limits");
    let given = [pair_of("maxPages", 1), pair_of("maxSvgNodes", 2)];
    assert_eq!(limits.pairs, given);
    limits
        .update_from_arg_matches(&matches(&[]))
        .expect("no limits");
    assert_eq!(limits.pairs, given);
    limits
        .update_from_arg_matches(&matches(&["--limit=maxPages=9"]))
        .expect("a limit");
    assert_eq!(limits.pairs, [pair_of("maxPages", 9)]);
}
