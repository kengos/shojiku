//! The server's own table: that `capabilities`, which lists it from a copy,
//! says the same, what its refusals end with, and a second parse of the
//! flags. What the flags do is in `tests/bin/limits`.

use super::*;
use clap::{Args, Command, FromArgMatches};
use shojiku_authoring::limits::rows;

#[test]
fn capabilities_lists_the_rows_of_this_table() {
    let limits = shojiku_authoring::capabilities().limits;
    let listed: Vec<_> = limits
        .iter()
        .filter(|limit| limit.hosts == ["mcp"])
        .map(|limit| (limit.key, limit.default, limit.most, limit.description))
        .collect();
    let own: Vec<_> = rows(ServerLimits::SPECS, ServerLimits::default())
        .map(|row| (row.key, row.default, row.most, row.doc))
        .collect();
    assert_eq!(listed, own);
    assert_eq!(
        own.iter().map(|row| row.0).collect::<Vec<_>>(),
        ["maxInlineBytes", "maxLineBytes"]
    );
}

#[test]
fn a_refusal_names_the_setting_only_while_it_can_be_raised() {
    let mut limits = ServerLimits::default();
    assert_eq!(limits.raises_inline(), " (`maxInlineBytes`)");
    assert_eq!(limits.raises_line(), " (`maxLineBytes`)");
    for (key, value) in [
        ("maxInlineBytes", 4_294_967_294),
        ("maxLineBytes", 4_294_967_294),
    ] {
        assert_eq!(limits.set(key, value), Set::Done);
    }
    assert_eq!(limits.raises_inline(), " (`maxInlineBytes`)");
    assert_eq!(limits.raises_line(), " (`maxLineBytes`)");
    assert_eq!(limits.set("maxInlineBytes", 4_294_967_295), Set::Done);
    assert_eq!(limits.raises_inline(), "");
    assert_eq!(limits.raises_line(), " (`maxLineBytes`)");
    assert_eq!(limits.set("maxLineBytes", 4_294_967_295), Set::Done);
    assert_eq!(limits.raises_line(), "");
    assert_eq!(limits.set("maxPages", 1), Set::NotMine);
}

#[test]
fn a_second_command_line_replaces_the_limits_only_when_it_has_some() {
    let matches = |flags: &[&str]| {
        let command = HostLimits::augment_args_for_update(Command::new("shojiku-mcp"));
        command.get_matches_from(["shojiku-mcp"].iter().chain(flags))
    };
    let mut limits = HostLimits::default();
    limits
        .update_from_arg_matches(&matches(&["--max-pages=3", "--max-line-bytes=9"]))
        .expect("two limits");
    let changed = |limits: &HostLimits| -> Vec<_> {
        limits
            .values()
            .zip(HostLimits::default().values())
            .filter(|(now, before)| now != before)
            .map(|(now, _)| now)
            .collect()
    };
    let given = [("maxPages", 3), ("maxLineBytes", 9)];
    assert_eq!(changed(&limits), given);

    let wrong = matches(&["--max-pages=0"]);
    limits.update_from_arg_matches(&wrong).expect_err("0");
    assert_eq!(changed(&limits), given);

    limits
        .update_from_arg_matches(&matches(&[]))
        .expect("no limits");
    assert_eq!(changed(&limits), given);

    limits
        .update_from_arg_matches(&matches(&["--max-inline-bytes=5"]))
        .expect("a limit");
    assert_eq!(changed(&limits), [("maxInlineBytes", 5)]);
}

#[test]
fn each_table_has_its_own_keys_and_no_other() {
    for (key, server, host) in [
        ("maxInlineBytes", true, true),
        ("maxLineBytes", true, true),
        ("maxPages", false, true),
        ("maxPagez", false, false),
    ] {
        assert_eq!(<ServerLimits as Table>::has(key), server, "{key}");
        assert_eq!(<HostLimits as Table>::has(key), host, "{key}");
    }
}
