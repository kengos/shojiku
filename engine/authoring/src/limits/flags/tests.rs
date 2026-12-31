//! The flags made from rows, in `-h` and `--help`, and the pairs a command
//! line gives them. What a host does with both is in the suite of its binary.

use super::*;
use clap::Command;

/// Two limits that no table has, so a new limit changes nothing here.
const ROWS: [LimitRow; 2] = [
    LimitRow {
        key: "maxCats",
        default: 3,
        most: 90,
        doc: "The most cats.",
    },
    LimitRow {
        key: "maxDogFood",
        default: 4,
        most: 80,
        doc: "The most food.",
    },
];

fn command() -> Command {
    Command::new("pets").args(flags(ROWS))
}

fn words(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[test]
fn each_row_is_a_flag_under_the_heading_of_the_limits() {
    assert_eq!(
        words(&command().render_long_help().to_string()),
        "Usage: pets [OPTIONS] \
         Options: -h, --help Print help (see a summary with '-h') \
         Limits (a whole number, 1 or more; an error calls `--max-pages` `maxPages`): \
         --max-cats <N> The most cats. Default 3, at most 90 \
         --max-dog-food <N> The most food. Default 4, at most 80"
    );
}

#[test]
fn the_short_help_leaves_the_flags_out() {
    assert_eq!(
        words(&command().render_help().to_string()),
        "Usage: pets [OPTIONS] Options: -h, --help Print help (see more with '--help')"
    );
}

#[test]
fn what_is_given_is_in_the_order_of_the_command_line_with_every_repeat() {
    let of = |line: &[&str]| {
        let matches = command().try_get_matches_from([&["pets"], line].concat());
        given(&matches.expect("the flags parse"), ROWS)
    };
    assert_eq!(of(&[]), []);
    let line = [
        "--max-dog-food",
        "7",
        "--max-cats=0",
        "--max-dog-food=18446744073709551615",
    ];
    assert_eq!(
        of(&line),
        [
            (2, ("maxDogFood", 7)),
            (4, ("maxCats", 0)),
            (6, ("maxDogFood", u64::MAX)),
        ]
    );
}

#[test]
fn a_value_that_is_not_a_number_of_64_bits_is_an_error_of_clap() {
    for value in ["many", "-1", "1.5", "", "18446744073709551616"] {
        let line = ["pets".to_string(), format!("--max-cats={value}")];
        assert!(command().try_get_matches_from(line).is_err(), "{value}");
    }
}
