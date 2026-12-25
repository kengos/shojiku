//! The `formatter_amounts` harness: values that spell placeholders pass the
//! comparison for listed and unlisted currencies and units, and the
//! comparison panics on a text that differs.

use super::*;

#[test]
fn values_that_spell_placeholders_pass_for_a_listed_currency_and_unit() {
    let input = "1234.5\nitem\n\
        number: { groupSeparator: \"{unit}\", decimalSeparator: \"{symbol}\" }\n\
        currency:\n  JPY: { symbol: \"{amount}\", name: \"x{amount}{name}\", precision: 2, \
        symbolFormat: \"{symbol} {amount}\" }\n\
        units:\n  item: { one: \"{unit}\", other: \"{amount}\" }\n\
        percentFormat: \"{amount} {amount}%\"\n";
    assert_eq!(number_layouts(input), 5);
}

#[test]
fn an_unlisted_currency_code_and_unit_key_pass() {
    // XTS has no display data in the pack, and neither does the key.
    assert_eq!(
        number_layouts("1\n{amount}\ncurrencyDefault: \"{amount}\"\n"),
        5
    );
    assert_eq!(
        number_layouts("-1234567\n{unit}\ncurrencyDefault: XTS\n"),
        5
    );
}

#[test]
fn a_builtin_pack_alone_passes() {
    assert_eq!(number_layouts("1234\nitem"), 5);
}

#[test]
fn an_input_the_harness_cannot_compare_formats_nothing() {
    assert_eq!(number_layouts(""), 0);
    assert_eq!(number_layouts("one\nitem"), 0);
    assert_eq!(number_layouts("1\nitem\nunits: [ unterminated"), 0);
    assert_eq!(
        number_layouts("1\nitem\npercentFormat: \"\\uE000{amount}\"\n"),
        0
    );
}

#[test]
fn a_marker_is_replaced_by_its_value_once() {
    let values = [
        (SYMBOL, format!("{{amount}}{GROUP}")),
        (GROUP, ",".to_string()),
    ];
    let marked = format!("{SYMBOL} 1{GROUP}234");
    assert_filled(&format!("{{amount}}{GROUP} 1,234"), &marked, &values);
}

#[test]
#[should_panic(expected = "filled from")]
fn a_text_that_differs_from_the_filled_markers_panics() {
    let values = [(SYMBOL, "{amount}".to_string())];
    assert_filled("1,234 1,234", &format!("{SYMBOL} 1,234"), &values);
}

#[test]
fn an_unlisted_code_keeps_its_own_decimal_places() {
    assert_eq!(number_layouts("1.5\nitem\ncurrencyDefault: KWD\n"), 5);
}

#[test]
fn a_listed_currency_with_no_name_passes() {
    let input = "1\nitem\ncurrencyDefault: XTS\ncurrency:\n  XTS: { symbol: \"{amount}\" }\n";
    assert_eq!(number_layouts(input), 5);
}

#[test]
fn an_overlay_that_lists_a_marker_as_a_code_or_unit_passes() {
    let input = "1\nnone\ncurrencyDefault: XTS\n\
        currency:\n  \"\\uE004\": { symbol: s, name: n }\n\
        units:\n  \"\\uE007\": { other: o }\n";
    assert_eq!(number_layouts(input), 5);
}

#[test]
fn a_unit_layout_that_holds_a_marker_is_not_compared() {
    let input = "1\nitem\nunits:\n  item: { other: o, format: \"\\uE000{amount}\" }\n";
    assert_eq!(number_layouts(input), 0);
}
