//! The library's own table: that `capabilities`, which lists it from a copy,
//! says the same, and which setting a refusal names. What a limit does to a
//! call is in `tests/capi/limits`.

use super::*;
use shojiku_authoring::limits::rows;

#[test]
fn capabilities_lists_the_rows_of_this_table() {
    let limits = shojiku_authoring::capabilities().limits;
    let listed: Vec<_> = limits
        .iter()
        .filter(|limit| limit.hosts == ["capi"])
        .map(|limit| (limit.key, limit.default, limit.most, limit.description))
        .collect();
    let own: Vec<_> = rows(RequestLimits::SPECS, RequestLimits::default())
        .map(|row| (row.key, row.default, row.most, row.doc))
        .collect();
    assert_eq!(listed, own);
    let numbers: Vec<_> = own.iter().map(|row| (row.0, row.1, row.2)).collect();
    assert_eq!(numbers, [("maxRequestBytes", 4_194_304, 4_294_967_295)]);
}

#[test]
fn every_field_has_a_row() {
    let mut limits = RequestLimits::default();
    assert_eq!(limits.set("maxRequestBytes", 7), Set::Done);
    let RequestLimits { max_request_bytes } = limits;
    assert_eq!(max_request_bytes, 7);
}

#[test]
fn a_cap_names_the_setting_only_while_it_can_be_raised() {
    let mut limits = RequestLimits::default();
    let named = Some("maxRequestBytes");
    for (value, setting) in [(1, named), (4_294_967_294, named), (4_294_967_295, None)] {
        assert_eq!(limits.set("maxRequestBytes", value), Set::Done);
        let max = value as usize;
        assert_eq!(limits.cap(), Cap { max, setting });
    }
}

#[test]
fn each_table_has_its_own_keys_and_no_other() {
    for (key, own, host) in [
        ("maxRequestBytes", true, true),
        ("maxPages", false, true),
        ("maxPagez", false, false),
    ] {
        assert_eq!(<RequestLimits as Table>::has(key), own, "{key}");
        assert_eq!(<HostLimits as Table>::has(key), host, "{key}");
    }
}
