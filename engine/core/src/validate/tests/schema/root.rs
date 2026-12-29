//! Params whose outermost value is not an object: one warning, and `null` read
//! as an object with no keys.

use super::*;

/// Every diagnostic of `params` against definitions that require `receipt`, for
/// a template that binds `receipt.number`, as `[code, severity, path, args,
/// message]`.
fn reported(defs: Option<&Definitions>, params: serde_json::Value) -> Vec<serde_json::Value> {
    let template = tpl("      - type: text\n        data: { key: receipt.number }\n");
    validate(defs, &template, Some(&params))
        .iter()
        .map(|d| json!([d.code.as_str(), d.severity, d.path, d.args, d.message]))
        .collect()
}

/// What the template's binding reports of params without the key.
fn missing_data() -> serde_json::Value {
    json!([
        "missing_data",
        "warning",
        "sections.body.items[0]",
        { "scope": "", "key": "receipt.number" },
        "params do not contain `receipt.number`",
    ])
}

#[test]
fn params_that_are_no_object_are_one_warning_before_the_templates_own() {
    for (params, actual) in [
        (json!([1, 2]), "array"),
        (json!("text"), "string"),
        (json!(""), "string"),
        (json!(7), "number"),
        (json!(true), "boolean"),
    ] {
        assert_eq!(
            reported(Some(&sdefs()), params.clone()),
            vec![
                json!([
                    "params_not_object",
                    "warning",
                    null,
                    { "actual": actual },
                    format!(
                        "params are not an object but {actual}; nothing in them was checked \
                         against the definitions"
                    ),
                ]),
                missing_data(),
            ]
        );
        assert_eq!(reported(None, params), vec![missing_data()]);
    }
}

#[test]
fn null_params_are_params_with_no_key() {
    let expected = vec![
        json!([
            "params_missing_required",
            "warning",
            null,
            { "key": "receipt" },
            "params do not contain required key `receipt`",
        ]),
        missing_data(),
    ];
    assert_eq!(reported(Some(&sdefs()), json!({})), expected);
    assert_eq!(reported(Some(&sdefs()), json!(null)), expected);
}
