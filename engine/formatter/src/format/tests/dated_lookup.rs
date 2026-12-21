//! The shared pattern lookup of the dated pick: the registry first, then
//! the pack tables in order, then nothing.

use crate::format::dated::declared_pattern;
use shojiku_core::{NamedFormat, NamedFormatKind};
use std::collections::BTreeMap;

fn registry(entries: &[(&str, &str)]) -> BTreeMap<String, NamedFormat> {
    entries
        .iter()
        .map(|(name, pattern)| {
            (
                name.to_string(),
                NamedFormat {
                    kind: NamedFormatKind::Date,
                    pattern: pattern.to_string(),
                },
            )
        })
        .collect()
}

fn table(entries: &[(&str, &str)]) -> BTreeMap<String, String> {
    entries
        .iter()
        .map(|(k, v)| (k.to_string(), v.to_string()))
        .collect()
}

#[test]
fn registry_wins_over_the_tables_and_the_tables_are_read_in_order() {
    let named = registry(&[("both", "REG"), ("reg-only", "REG2")]);
    let first = table(&[("both", "T1"), ("shared", "T1S")]);
    let second = table(&[("second-only", "T2"), ("shared", "T2S")]);
    let tables = [Some(&first), Some(&second)];
    let find = |name| declared_pattern(name, Some(&named), &tables);
    assert_eq!(find("reg-only"), Some("REG2"));
    assert_eq!(find("both"), Some("REG"));
    assert_eq!(find("shared"), Some("T1S"));
    assert_eq!(find("second-only"), Some("T2"));
    assert_eq!(find("missing"), None);
    assert_eq!(declared_pattern("both", None, &tables), Some("T1"));
    assert_eq!(
        declared_pattern("second-only", None, &[Some(&first), None]),
        None
    );
}
