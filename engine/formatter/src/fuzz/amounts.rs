//! The `formatter_amounts` harness: one number formatted as a currency, a
//! quantity and a percentage against a ja-JP pack with an overlaid value and
//! layout tables, compared with the same layouts filled with marker
//! characters.

use crate::lang::currency_fraction_digits;
use crate::{FormatContext, LangPack, format_value};
use serde_json::Value;
use shojiku_core::{FieldSpec, FieldType};

#[cfg(test)]
mod tests;

/// Private-use characters standing for the values a layout takes. None of
/// them spells a placeholder or a part of one.
const GROUP: char = '\u{e000}';
const DECIMAL: char = '\u{e001}';
const SYMBOL: char = '\u{e002}';
const NAME: char = '\u{e003}';
const CODE: char = '\u{e004}';
const ONE: char = '\u{e005}';
const OTHER: char = '\u{e006}';
const KEY: char = '\u{e007}';
const MARKERS: [char; 8] = [GROUP, DECIMAL, SYMBOL, NAME, CODE, ONE, OTHER, KEY];

/// Formats one number as a currency (`default`, `symbol`, `name`), a
/// quantity and a percentage, and returns how many of the five texts were
/// compared.
///
/// The first line of `input` is the number (a JSON number), the second the
/// quantity's unit key, and any further lines a locale-pack overlay
/// deep-merged onto the builtin ja-JP pack. A number or overlay that does
/// not parse ends the run, and so does a layout that holds a marker
/// character, which the comparison cannot tell from a marker.
///
/// Each text is compared with the text of a second pack and field, which
/// hold the same layouts and a marker character in place of each separator,
/// symbol, name, currency code, unit word and unknown unit key, after every
/// marker is replaced by the value it stands for.
///
/// # Panics
///
/// Panics when [`assert_filled`] fails for one of the five texts.
pub fn number_layouts(input: &str) -> usize {
    let mut lines = input.splitn(3, '\n');
    let number = lines.next().unwrap_or_default();
    let key = lines.next().unwrap_or_default();
    let overlay = lines.next().filter(|text| !text.trim().is_empty());
    let Ok(number) = serde_json::from_str::<serde_json::Number>(number) else {
        return 0;
    };
    let Ok(Some(pack)) = LangPack::builtin("ja-JP", overlay) else {
        return 0;
    };
    if layouts(&pack).any(|layout| layout.contains(MARKERS)) {
        return 0;
    }
    let mut marked = pack.clone();
    let mut values = vec![
        (GROUP, pack.number.group_separator.clone()),
        (DECIMAL, pack.number.decimal_separator.clone()),
    ];
    marked.number.group_separator = GROUP.to_string();
    marked.number.decimal_separator = DECIMAL.to_string();

    let money = field_spec(FieldType::Currency);
    let mut marked_money = field_spec(FieldType::Currency);
    let code = pack.currency_default.as_deref().unwrap_or("JPY");
    match marked.currency.get_mut(code) {
        Some(display) => {
            values.push((
                SYMBOL,
                std::mem::replace(&mut display.symbol, SYMBOL.into()),
            ));
            if let Some(name) = display.name.as_mut() {
                values.push((NAME, std::mem::replace(name, NAME.into())));
            }
        }
        None => {
            // The code is printed, so it is marked too. Its decimal places
            // come from the code, so the marked field states them.
            values.push((CODE, code.to_string()));
            marked.currency_default = Some(CODE.into());
            marked.currency.remove(&CODE.to_string());
            marked_money.precision = Some(currency_fraction_digits(code));
        }
    }

    let mut quantity = field_spec(FieldType::Quantity);
    let mut marked_quantity = field_spec(FieldType::Quantity);
    quantity.unit = Some(key.to_string());
    marked_quantity.unit = Some(key.to_string());
    match marked.units.get_mut(key) {
        Some(unit) => {
            if let Some(one) = unit.one.as_mut() {
                values.push((ONE, std::mem::replace(one, ONE.into())));
            }
            values.push((OTHER, std::mem::replace(&mut unit.other, OTHER.into())));
        }
        None => {
            values.push((KEY, key.to_string()));
            marked.units.remove(&KEY.to_string());
            marked_quantity.unit = Some(KEY.into());
        }
    }

    let percentage = field_spec(FieldType::Percentage);
    let value = Value::Number(number);
    let mut compared = 0;
    for (spec, marked_spec, variant) in [
        (&money, &marked_money, Some("default")),
        (&money, &marked_money, Some("symbol")),
        (&money, &marked_money, Some("name")),
        (&quantity, &marked_quantity, None),
        (&percentage, &percentage, None),
    ] {
        let ctx = FormatContext::default();
        let got = format_value(&value, Some(spec), variant, ctx, &pack);
        let expected = format_value(&value, Some(marked_spec), variant, ctx, &marked);
        // A pair is compared when both give a text.
        for (got, expected) in got.iter().zip(&expected) {
            assert_filled(&got.text, &expected.text, &values);
            compared += 1;
        }
    }
    compared
}

/// Asserts that `text` is `marked` with every marker character replaced by
/// its value in `values`. `marked` is read once, one character at a time, so
/// a value is never searched for markers or placeholders.
///
/// # Panics
///
/// Panics when the two differ.
fn assert_filled(text: &str, marked: &str, values: &[(char, String)]) {
    let mut expected = String::new();
    for c in marked.chars() {
        match values.iter().find(|(marker, _)| *marker == c) {
            Some((_, value)) => expected.push_str(value),
            None => expected.push(c),
        }
    }
    assert_eq!(text, expected, "filled from {marked:?}");
}

/// Every layout of `pack` that `format_value` fills with a value.
fn layouts(pack: &LangPack) -> impl Iterator<Item = &str> {
    pack.currency
        .values()
        .flat_map(|c| [c.symbol_format.as_str(), c.name_format.as_str()])
        .chain(pack.units.values().filter_map(|u| u.format.as_deref()))
        .chain([pack.unit_format.as_str(), pack.percent_format.as_str()])
}

/// A field of `field_type` with nothing else declared.
fn field_spec(field_type: FieldType) -> FieldSpec {
    FieldSpec {
        field_type,
        currency: None,
        precision: None,
        unit: None,
        format: None,
        formats: Vec::new(),
        placeholder: None,
        enum_labels: Vec::new(),
        enum_values: Vec::new(),
    }
}
