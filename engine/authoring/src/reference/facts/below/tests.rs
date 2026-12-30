//! `shojiku_core::facts::below` against the engine: a value written on one
//! layer at a time, and what the text, cell or band that reads it draws.
//! `table` covers a table's own layers, `items` the items, the spans and the
//! marks.

use serde_json::Value;
use shojiku_core::StyleKey;
use shojiku_core::facts::{self, Below, Layer, Part, Surface};

mod items;
mod table;

/// A style key and the values the tests write for it.
struct Sample {
    key: StyleKey,
    /// Draws something other than the unset key does.
    value: &'static str,
    /// Hides `value` when it is written on a nearer layer: the key's initial
    /// value, or another value where an unset key has none to write.
    nearer: Nearer,
    /// The key acts in vertical text only.
    vertical: bool,
    /// What else the surface's own style needs for the key to show.
    with: &'static str,
}

/// What a nearer layer writes to hide a value further out.
#[derive(Clone, Copy)]
enum Nearer {
    /// The value that draws what leaving the key out draws.
    Initial(&'static str),
    /// A value that draws something of its own.
    Other(&'static str),
}

use Nearer::{Initial, Other};

const fn sample(key: StyleKey, value: &'static str, nearer: Nearer) -> Sample {
    Sample {
        key,
        value,
        nearer,
        vertical: false,
        with: "",
    }
}

const fn vertical(key: StyleKey, value: &'static str, initial: &'static str) -> Sample {
    Sample {
        vertical: true,
        ..sample(key, value, Initial(initial))
    }
}

/// A key that draws nothing without a border.
const fn bordered(key: StyleKey, value: &'static str, nearer: Nearer) -> Sample {
    Sample {
        with: "borderWidth: 2",
        ..sample(key, value, nearer)
    }
}

/// Every style key once, which `every_key_has_a_sample` holds.
const SAMPLES: [Sample; 24] = [
    sample(StyleKey::FontSize, "13", Initial("10")),
    sample(StyleKey::FontFamily, "ipamj-mincho", Other("biz-ud-gothic")),
    sample(StyleKey::LineHeight, "2", Initial("1.4")),
    sample(StyleKey::Color, "\"#ff0000\"", Initial("\"#000000\"")),
    sample(StyleKey::TextAlign, "right", Initial("left")),
    // An unset key is `middle` in a table and `top` in a text, so the suites
    // name the initial value themselves.
    sample(StyleKey::VerticalAlign, "bottom", Other("top")),
    sample(StyleKey::LineBreak, "anywhere", Initial("normal")),
    sample(
        StyleKey::TextSpacingTrim,
        "trim_start",
        Initial("space_all"),
    ),
    vertical(StyleKey::HangingPunctuation, "allow_end", "none"),
    sample(
        StyleKey::BackgroundColor,
        "\"#ffeedd\"",
        Other("\"#ddeeff\""),
    ),
    sample(StyleKey::BorderWidth, "3", Initial("0")),
    bordered(StyleKey::BorderColor, "\"#ff0000\"", Initial("\"#000000\"")),
    bordered(StyleKey::BorderStyle, "dashed", Initial("solid")),
    bordered(StyleKey::BorderRadius, "4", Other("8")),
    sample(StyleKey::TextOverflow, "clip", Initial("visible")),
    sample(StyleKey::FontWeight, "bold", Initial("normal")),
    sample(StyleKey::FontStyle, "italic", Initial("normal")),
    sample(StyleKey::LetterSpacing, "3", Initial("0")),
    sample(StyleKey::Overflow, "hidden", Initial("visible")),
    sample(StyleKey::TextDecoration, "underline", Initial("none")),
    bordered(StyleKey::Opacity, "0.5", Initial("1")),
    sample(
        StyleKey::WritingMode,
        "vertical_rl",
        Initial("horizontal_tb"),
    ),
    vertical(StyleKey::TextOrientation, "upright", "mixed"),
    vertical(StyleKey::TextCombineUpright, "{ digits: 2 }", "none"),
];

#[test]
fn every_key_has_a_sample() {
    let keys: Vec<StyleKey> = SAMPLES.iter().map(|sample| sample.key).collect();
    assert_eq!(keys, StyleKey::ALL);
}

/// A slot of the page and the value written on it.
type At<'a> = (&'a str, &'a str);

/// The style a slot gets from `at`, a value for each slot that has one, after
/// what the slot has already.
fn style_at(slot: &str, already: &str, sample: &Sample, at: &[At<'_>]) -> String {
    let written = at
        .iter()
        .filter(|(name, _)| *name == slot)
        .map(|(_, value)| format!("{}: {value}", sample.key.as_str()));
    let already = (!already.is_empty()).then(|| already.to_string());
    already
        .into_iter()
        .chain(written)
        .collect::<Vec<_>>()
        .join(", ")
}

/// The layers the table gives `part` of `surface` for `key`, none where it
/// has no row.
fn layers_below(surface: Surface, key: StyleKey, part: Part) -> &'static [Layer] {
    facts::below(surface, key)
        .iter()
        .find(|below| below.part == part)
        .map_or(&[], |below| below.layers)
}

/// Holds one part of one surface to the engine. `draw` lays the document out
/// with a value on each named slot and answers what the part draws; `own` is
/// the slot of the surface itself, and `slots` every other slot with the layer
/// it is, a layer's own slots from the inside out. Answers whether the part reads the key at all.
fn check_part(
    (surface, sample, part): (Surface, &Sample, Part),
    own: &str,
    slots: &[(Layer, &'static str)],
    draw: &dyn Fn(&[At<'_>]) -> Vec<Value>,
    wrong: &mut Vec<String>,
) -> bool {
    let Sample { key, value, .. } = *sample;
    let name = key.as_str();
    let nothing = draw(&[]);
    let on_itself = draw(&[(own, value)]);
    let layers = layers_below(surface, key, part);
    if on_itself == nothing {
        if !layers.is_empty() {
            wrong.push(format!("{surface:?} {name}: {part:?} does not read it"));
        }
        return false;
    }
    for (layer, at) in slots {
        let expected = if layers.contains(layer) {
            &on_itself
        } else {
            &nothing
        };
        if draw(&[(at, value)]) != *expected {
            wrong.push(format!(
                "{surface:?} {name}: {part:?} from {layer:?}, listed: {}",
                layers.contains(layer)
            ));
        }
    }
    let mut inward: Vec<&str> = vec![own];
    for layer in layers {
        let of_layer = slots.iter().filter(|(slot, _)| slot == layer);
        inward.extend(of_layer.map(|(_, at)| *at));
    }
    for (at, far) in inward.iter().enumerate() {
        for near in &inward[..at] {
            let (hiding, expected) = match sample.nearer {
                Initial(hiding) => (hiding, nothing.clone()),
                Other(hiding) => (hiding, draw(&[(near, hiding)])),
            };
            if draw(&[(near, hiding), (far, value)]) != expected {
                wrong.push(format!(
                    "{surface:?} {name}: {part:?}: {near} does not hide {far}"
                ));
            }
        }
    }
    true
}

/// Every row the table has for `key` on `surface` is one the suite draws: its
/// part is one of `parts`, and each of its layers has a slot. `check_part`
/// asks for the rows of the parts it is given, so a row of another part, or a
/// layer no slot writes on, would pass it unseen.
fn rows_are_drawn(
    (surface, key): (Surface, StyleKey),
    parts: &[Part],
    slots: &[(Layer, &'static str)],
    wrong: &mut Vec<String>,
) {
    for row in facts::below(surface, key) {
        if !parts.contains(&row.part) {
            wrong.push(format!("{surface:?} {key:?}: no {:?} is drawn", row.part));
        }
        for layer in row.layers {
            if !slots.iter().any(|(slot, _)| slot == layer) {
                wrong.push(format!("{surface:?} {key:?}: no slot is {layer:?}"));
            }
        }
    }
}

/// The suites draw a table's layers, the items that take a `style:`, a span
/// and a mark. No other surface has a row: the document's style has nothing
/// outside it, and the other items take no style key.
#[test]
fn a_surface_no_suite_draws_has_no_row() {
    let items = super::super::surfaces::styled_nodes().into_iter();
    let items = items.map(|(_, surface)| surface);
    let mut drawn: Vec<Surface> = items
        .filter(|surface| matches!(surface, Surface::Item(_)))
        .chain(table::surfaces())
        .chain([Surface::Span, Surface::Mark])
        .collect();
    drawn.sort();
    drawn.dedup();
    let left: Vec<Surface> = facts::surfaces()
        .filter(|surface| !drawn.contains(surface))
        .collect();
    assert_eq!(left.len(), 5, "the document and four items: {left:?}");
    assert!(left.contains(&Surface::Document));
    for surface in left {
        for key in facts::keys() {
            assert_eq!(facts::below(surface, key), &[], "{surface:?} {key:?}");
        }
    }
}

/// Every row names a part once and lists a layer once.
#[test]
fn no_row_repeats_a_part_or_a_layer() {
    for (surface, key) in
        facts::surfaces().flat_map(|surface| facts::keys().map(move |key| (surface, key)))
    {
        let rows: &[Below] = facts::below(surface, key);
        for (at, row) in rows.iter().enumerate() {
            assert!(!row.layers.is_empty(), "{surface:?} {key:?}");
            assert!(rows[..at].iter().all(|other| other.part != row.part));
            for (at, layer) in row.layers.iter().enumerate() {
                assert!(!row.layers[..at].contains(layer), "{surface:?} {key:?}");
            }
        }
    }
}
