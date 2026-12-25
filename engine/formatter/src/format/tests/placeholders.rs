//! A symbol, name, unit word, unit key or number separator that spells a
//! placeholder is printed as written: the text put into a layout is never
//! read for placeholders again.

use super::*;

/// A pack whose values and group separator are given by `yaml`, over the
/// default layouts.
fn pack(yaml: &str) -> LangPack {
    LangPack::from_yaml_str(&format!("id: x\n{yaml}")).expect("pack")
}

#[test]
fn a_symbol_that_spells_amount_is_printed_as_written() {
    let pack =
        pack("currency:\n  JPY: { symbol: \"{amount}\", symbolFormat: \"{symbol} {amount}\" }\n");
    let spec = spec(FieldType::Currency);
    let out = fmt(&json!(1234), Some(&spec), Some("symbol"), &pack);
    assert_eq!(out, "{amount} 1,234");
}

#[test]
fn a_currency_name_that_spells_amount_is_printed_as_written() {
    let pack = pack("currency:\n  JPY: { symbol: y, name: \"x{amount}x\" }\n");
    let spec = spec(FieldType::Currency);
    let out = fmt(&json!(1234), Some(&spec), Some("name"), &pack);
    assert_eq!(out, "1,234 x{amount}x");
}

#[test]
fn a_separator_that_spells_unit_stays_in_the_amount_of_a_quantity() {
    let pack = pack("number: { groupSeparator: \"{unit}\" }\nunits:\n  item: { other: pcs }\n");
    let spec = spec(FieldType::Quantity);
    let out = fmt(&json!(1234), Some(&spec), None, &pack);
    assert_eq!(out, "1{unit}234 pcs");
}

#[test]
fn a_separator_that_spells_unit_stays_in_the_amount_of_an_unknown_unit() {
    let pack = pack("number: { groupSeparator: \"{unit}\" }\n");
    let mut spec = spec(FieldType::Quantity);
    spec.unit = Some("{amount}".to_string());
    let out = fmt_warn(&json!(1234), Some(&spec), None, &pack);
    assert_eq!(
        out,
        Formatted {
            text: "1{unit}234 {amount}".to_string(),
            warning: Some(FormatWarning::UnknownUnit("{amount}".to_string())),
        }
    );
}

#[test]
fn an_unknown_placeholder_and_a_lone_brace_stay_in_the_layout() {
    let pack = pack("percentFormat: \"{{amount} {other} {amount}% {\"\n");
    let spec = spec(FieldType::Percentage);
    let out = fmt(&json!(0.5), Some(&spec), None, &pack);
    assert_eq!(out, "{50 {other} 50% {");
}
