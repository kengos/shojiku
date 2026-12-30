//! What a finding of a kind this crate has no code for becomes: no outside
//! document makes one, so these call the two functions that decide it.

use super::*;

#[test]
fn a_finding_that_is_only_a_key_has_its_code_by_its_name() {
    for (name, code) in [
        ("missing_required", "params_missing_required"),
        ("unknown_key", "params_unknown_key"),
        ("enum_mismatch", "params_enum_mismatch"),
    ] {
        let diag = keyed(name, "order.code").expect("known");
        assert_eq!(diag.code, code);
        assert_eq!(diag.args.len(), 1);
        assert_eq!(diag.args["key"], "order.code".into());
    }
    assert!(keyed("a_later_finding", "order.code").is_none());
}

/// What [`list`] pushes, as `(code, count)`, for two known findings around
/// `unknown` ones and `unreported` more.
fn listed(unknown: usize, unreported: u64) -> Vec<(String, Option<f64>)> {
    let known = |key: &str| keyed("unknown_key", key);
    let mut found = vec![known("a")];
    found.extend((0..unknown).map(|_| None));
    found.push(known("b"));
    let mut diags = Diagnostics::new();
    list(found, unreported, Code::ParamsFindingsOmitted, &mut diags);
    diags
        .iter()
        .map(|diag| {
            let count = serde_json::to_value(diag.args.get("count")).expect("an arg");
            (diag.code.as_str().to_string(), count.as_f64())
        })
        .collect()
}

#[test]
fn a_finding_without_a_code_is_counted_with_the_ones_not_reported() {
    let known = || vec![("params_unknown_key".to_string(), None); 2];
    let counted = |count: f64| {
        let mut all = known();
        all.push(("params_findings_omitted".to_string(), Some(count)));
        all
    };
    assert_eq!(listed(0, 0), known());
    assert_eq!(listed(2, 0), counted(2.0));
    assert_eq!(listed(0, 3), counted(3.0));
    assert_eq!(listed(2, 3), counted(5.0));
}
