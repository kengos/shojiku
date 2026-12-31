//! The pair check over a host's table: a struct that holds the engine's
//! `Limits` and a table of its own goes through the same check, with keys of
//! both in one list, refusals of both in the order given, and a repeat
//! found across the two; and a table whose `has` and `set` disagree.

use super::*;
use crate::Limits;
use serde_json::json;
use shojiku_core::LimitSpec;
use shojiku_core::limit;

/// A host's own limit, as a host would write it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct RequestLimits {
    max_request_bytes: u64,
}

impl Default for RequestLimits {
    fn default() -> Self {
        Self {
            max_request_bytes: 4_096,
        }
    }
}

const REQUEST_SPECS: &[LimitSpec<RequestLimits>] = &[LimitSpec::new(
    "maxRequestBytes",
    65_536,
    "The most bytes one request may have.",
    |limits| limits.max_request_bytes,
    |limits, value| {
        limits.max_request_bytes = value;
        Ok(())
    },
)];

impl Table for RequestLimits {
    fn set(&mut self, key: &str, value: u64) -> Set {
        limit::set(REQUEST_SPECS, self, key, value)
    }

    fn has(key: &str) -> bool {
        limit::has(REQUEST_SPECS, key)
    }
}

/// The engine's limits and the host's, as one table.
#[derive(Debug, Default, PartialEq)]
struct HostLimits {
    engine: Limits,
    request: RequestLimits,
}

impl Table for HostLimits {
    fn set(&mut self, key: &str, value: u64) -> Set {
        match self.engine.set(key, value) {
            Set::NotMine => self.request.set(key, value),
            answered => answered,
        }
    }

    fn has(key: &str) -> bool {
        Limits::has(key) || RequestLimits::has(key)
    }
}

fn echo(key: &str) -> Echo {
    Echo::inline(key)
}

fn out_of_range(key: &'static str, given: u64, most: u64) -> LimitError {
    LimitError::OutOfRange(OutOfRange { key, given, most })
}

#[test]
fn a_host_key_and_an_engine_key_are_set_from_one_list() {
    let limits: HostLimits =
        from_pairs([("maxRequestBytes", 8_192), ("maxPreviewPixels", 123)]).expect("limits");
    assert_eq!(limits.request.max_request_bytes, 8_192);
    assert_eq!(limits.engine.png.max_pixels(), 123);

    // Either alone leaves the other at its default, in either table.
    let host_only: HostLimits = from_pairs([("maxRequestBytes", 65_536)]).expect("limits");
    assert_eq!(host_only.request.max_request_bytes, 65_536);
    assert_eq!(host_only.engine, Limits::default());
    let engine_only: HostLimits = from_pairs([("maxPreviewPixels", 1)]).expect("limits");
    assert_eq!(engine_only.request, RequestLimits::default());
    assert_eq!(engine_only.engine.png.max_pixels(), 1);
    assert_eq!(from_pairs::<HostLimits>([]), Ok(HostLimits::default()));
}

#[test]
fn the_engines_limits_alone_do_not_have_the_hosts_key() {
    assert_eq!(
        from_pairs::<Limits>([("maxRequestBytes", 8_192)]),
        Err(vec![LimitError::UnknownKey {
            key: echo("maxRequestBytes")
        }])
    );
}

#[test]
fn refusals_of_both_tables_come_back_in_the_order_given() {
    assert_eq!(
        from_pairs::<HostLimits>([
            ("maxRequestBytes", 65_537),
            ("maxPreviewPixels", 0),
            ("maxPagez", 1),
            ("maxRequestBytes", 1),
        ]),
        Err(vec![
            out_of_range("maxRequestBytes", 65_537, 65_536),
            out_of_range("maxPreviewPixels", 0, 536_870_911),
            LimitError::UnknownKey {
                key: echo("maxPagez")
            },
            LimitError::Duplicate {
                key: echo("maxRequestBytes")
            },
        ])
    );
    assert_eq!(
        from_pairs::<HostLimits>([("maxPreviewPixels", 536_870_912), ("maxRequestBytes", 0)]),
        Err(vec![
            out_of_range("maxPreviewPixels", 536_870_912, 536_870_911),
            out_of_range("maxRequestBytes", 0, 65_536),
        ])
    );
}

#[test]
fn a_repeat_is_found_with_keys_of_the_other_table_between() {
    assert_eq!(
        from_pairs::<HostLimits>([
            ("maxPreviewPixels", 10),
            ("maxRequestBytes", 10),
            ("maxPreviewPixels", 20),
            ("maxRequestBytes", 20),
        ]),
        Err(vec![
            LimitError::Duplicate {
                key: echo("maxPreviewPixels")
            },
            LimitError::Duplicate {
                key: echo("maxRequestBytes")
            },
        ])
    );
}

#[test]
fn json_values_are_judged_the_same_for_a_hosts_key() {
    let pairs = [
        ("maxRequestBytes".to_string(), json!("many")),
        ("maxPreviewPixels".to_string(), json!(1.5)),
        ("maxPagez".to_string(), json!("many")),
        ("maxRequestBytes".to_string(), json!(1)),
    ];
    assert_eq!(
        from_json_pairs::<HostLimits>(&pairs),
        Err(vec![
            LimitError::NotAnInteger {
                key: echo("maxRequestBytes")
            },
            LimitError::NotAnInteger {
                key: echo("maxPreviewPixels")
            },
            LimitError::UnknownKey {
                key: echo("maxPagez")
            },
            LimitError::Duplicate {
                key: echo("maxRequestBytes")
            },
        ])
    );
    let good = [
        ("maxPreviewPixels".to_string(), json!(7)),
        ("maxRequestBytes".to_string(), json!(9)),
    ];
    let limits: HostLimits = from_json_pairs(&good).expect("limits");
    assert_eq!(
        (
            limits.engine.png.max_pixels(),
            limits.request.max_request_bytes
        ),
        (7, 9)
    );
}

/// A table that says it has every key and sets none.
#[derive(Debug, Default, PartialEq)]
struct Disagreeing;

impl Table for Disagreeing {
    fn set(&mut self, _key: &str, _value: u64) -> Set {
        Set::NotMine
    }

    fn has(_key: &str) -> bool {
        true
    }
}

#[test]
fn a_key_a_table_has_and_then_disowns_is_unknown() {
    assert_eq!(
        from_pairs::<Disagreeing>([("maxAnything", 1)]),
        Err(vec![LimitError::UnknownKey {
            key: echo("maxAnything")
        }])
    );
}

#[test]
fn refusals_are_one_line_in_the_order_given() {
    let of = |pairs: &[(&str, u64)]| Limits::from_pairs(pairs.iter().copied());
    let one = of(&[("maxPages", 0)]).expect_err("out of range");
    assert_eq!(
        refusals(&one),
        "the limit `maxPages` is 0; it must be from 1 to 4294967294"
    );
    let two = of(&[("maxPagez", 1), ("maxPages", 1), ("maxPages", 2)]).expect_err("refused");
    assert_eq!(
        refusals(&two),
        "unknown limit `maxPagez`; the limit `maxPages` is given twice"
    );
    assert_eq!(refusals(&[]), "");
}
