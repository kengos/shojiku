//! The range of values each key takes, as the standard JSON Schema keywords.

use super::{Extension, ext};
use serde_json::json;
use shojiku_core::facts::{self, ScalarRange};

/// Every range keyword the catalog's shapes do not already carry.
pub fn extensions() -> Vec<Extension> {
    let mut out = Vec::new();
    for key in facts::keys() {
        if let Some(range) = facts::range(key) {
            bounds(&mut out, &format!("Style.{}", key.as_str()), range);
        }
    }
    // Not in `facts::range`, whose bounds have both ends: a radius too large
    // for its box is shrunk to fit, not replaced.
    out.push(ext("Style.borderRadius", "minimum", json!(0.0)));
    bounds(&mut out, "LineStyle.width", facts::LINE_WIDTH);
    bounds(&mut out, "LineStyle.opacity", facts::OPACITY);
    out
}

fn bounds(out: &mut Vec<Extension>, node: &str, range: ScalarRange) {
    let min = if range.min_exclusive {
        "exclusiveMinimum"
    } else {
        "minimum"
    };
    out.push(ext(node, min, json!(range.min)));
    out.push(ext(node, "maximum", json!(range.max)));
}
