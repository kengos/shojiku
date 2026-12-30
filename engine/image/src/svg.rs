//! SVG subset parsing: markup -> flattened solid-color path list.
//!
//! Shojiku deliberately does not use resvg/usvg: they are MPL-2.0
//! licensed and their text stack pulls the unmaintained ttf-parser, both
//! of which `engine/deny.toml` rejects. Slip/invoice assets (logos,
//! stamps, QR codes) need only a small vector subset, parsed here with
//! roxmltree + svgtypes: `g/path/rect/circle/ellipse/line/polyline/
//! polygon`, `transform`, and solid `fill`/`stroke`. Transforms are
//! flattened into viewBox coordinates at parse time, so renderers only
//! scale the finished tree into the target box (they never re-measure).
//! Unsupported features degrade to deduplicated warnings the caller can
//! surface as diagnostics.

use crate::error::ImageError;
use crate::geom::PathCmd;
use crate::limits::ImageLimits;
use std::str::FromStr;
use svgtypes::{Length, ViewBox};

mod bound;
mod gradient;
mod length;
mod markup;
mod paint;
mod path;
mod style;
#[cfg(test)]
mod tests;
mod walk;
mod warnings;

pub use paint::{
    Affine, GradientStop, GradientTransform, LinearGradient, RadialGradient, SpreadMode, SvgPaint,
};

use bound::{Bound, check_viewbox};
pub(crate) use bound::{
    GRADIENT_DROPPED, NON_FINITE, OUT_OF_RANGE, RANGE_RATIO, STROKE_DROPPED, VIEWBOX_MAX,
    VIEWBOX_MIN,
};
use length::is_user_unit;
pub(crate) use paint::MAX_GRADIENT_STOPS;
use style::{PaintRef, Style};
use walk::ParseCtx;
pub(crate) use warnings::MAX_WARNINGS;
use warnings::Warnings;

/// The deepest group nesting accepted. The walk recurses once a level, so
/// this guards the stack; it is not a limit a host can set.
const MAX_GROUP_DEPTH: usize = 32;

/// A styled, flattened path.
///
/// [`parse_svg`] emits only paths the renderers can draw in `f32`: every
/// coordinate is finite and at most 1000 viewBox widths (x) or heights (y)
/// from the viewBox origin, the stroke width is at most 1000 times the
/// smaller viewBox side, and every gradient number is at most 2000 times
/// the larger viewBox side. The renderers rely on these limits: a path built by
/// hand outside them can make the PDF backend panic or the PNG backend
/// skip it.
#[derive(Debug, Clone)]
pub struct SvgPath {
    /// Drawing commands in viewBox coordinates.
    pub cmds: Vec<PathCmd>,
    /// Fill paint (solid or gradient, in viewBox coordinates), if any.
    pub fill: Option<SvgPaint>,
    /// Solid stroke color (0..=1 RGB), if any.
    pub stroke: Option<(f32, f32, f32)>,
    /// Stroke width in viewBox units; 0 when `stroke` is `None`.
    pub stroke_width: f64,
}

/// A parsed SVG document reduced to solid-color paths.
#[derive(Debug, Clone)]
pub struct SvgTree {
    /// ViewBox width, from 0.001 to 1,000,000.
    pub width: f64,
    /// ViewBox height, from 0.001 to 1,000,000.
    pub height: f64,
    /// Paths in document order.
    pub paths: Vec<SvgPath>,
    /// Unsupported-feature notes, deduplicated: at most 1,000, the last of
    /// which says so when there are more.
    pub warnings: Vec<String>,
}

impl SvgTree {
    /// The matrix that maps this tree's viewBox (`0..width`, `0..height`)
    /// onto the box at `(x, y)` that is `w` wide and `h` tall: each axis is
    /// scaled by box size over viewBox size, then translated to the box
    /// origin. `width` and `height` are above zero ([`parse_svg`] checks
    /// them), so the divisions are finite.
    pub fn viewbox_to_box(&self, x: f64, y: f64, w: f64, h: f64) -> Affine {
        [w / self.width, 0.0, 0.0, h / self.height, x, y]
    }
}

/// Parses SVG markup into an [`SvgTree`]. More elements than
/// [`ImageLimits::max_svg_nodes`] are refused, and so are groups nested
/// more than 32 levels deep, more than 1,024 namespace declarations, more
/// than 256 other attributes on one element and a namespace name over 256
/// bytes.
pub fn parse_svg(text: &str, limits: &ImageLimits) -> Result<SvgTree, ImageError> {
    parse_within(text, limits.max_svg_nodes(), MAX_GROUP_DEPTH)
}

/// [`parse_svg`] under the node and depth caps given.
fn parse_within(text: &str, max_nodes: usize, max_depth: usize) -> Result<SvgTree, ImageError> {
    markup::check(text)?;
    let doc = roxmltree::Document::parse(text).map_err(|e| ImageError::Svg(format!("xml: {e}")))?;
    let root = doc.root_element();
    if root.tag_name().name() != "svg" {
        return Err(ImageError::Svg(format!(
            "root element is <{}>, expected <svg>",
            root.tag_name().name()
        )));
    }
    let (min_x, min_y, width, height) = svg_size(&root)?;
    let mut warnings = Warnings::default();
    let gradients = gradient::collect(&doc, &mut warnings);
    let mut ctx = ParseCtx {
        warnings,
        nodes: 0,
        max_nodes,
        max_depth,
        gradients,
        view: (width, height),
        bound: Bound::new((width, height)),
    };
    let mut paths = Vec::new();
    let base = style::Affine::translate(-min_x, -min_y);
    let style = Style {
        fill: Some(PaintRef::Solid((0.0, 0.0, 0.0))),
        stroke: None,
        stroke_width: 1.0,
    };
    ctx.walk_children(&root, &base, &style, 0, &mut paths)?;
    Ok(SvgTree {
        width,
        height,
        paths,
        warnings: ctx.warnings.into_vec(),
    })
}

/// Resolves the document coordinate space: viewBox, else width/height,
/// refused outside the limits [`check_viewbox`] states.
fn svg_size(root: &roxmltree::Node) -> Result<(f64, f64, f64, f64), ImageError> {
    let size = match root.attribute("viewBox") {
        // svgtypes rejects non-finite numbers and w/h <= 0 itself.
        Some(raw) => {
            let vb =
                ViewBox::from_str(raw).map_err(|e| ImageError::Svg(format!("viewBox: {e}")))?;
            (vb.x, vb.y, vb.w, vb.h)
        }
        None => {
            let w = parse_dimension(root.attribute("width"))?;
            let h = parse_dimension(root.attribute("height"))?;
            (0.0, 0.0, w, h)
        }
    };
    check_viewbox(size.0, size.1, size.2, size.3)?;
    Ok(size)
}

/// Parses a width/height attribute; only unitless/px lengths make sense
/// for an embedded asset.
fn parse_dimension(attr: Option<&str>) -> Result<f64, ImageError> {
    let raw = attr
        .ok_or_else(|| ImageError::Svg("svg has neither viewBox nor width/height".to_string()))?;
    let len = Length::from_str(raw).map_err(|e| ImageError::Svg(format!("length `{raw}`: {e}")))?;
    if !is_user_unit(len.unit) {
        return Err(ImageError::Svg(format!("unsupported unit in `{raw}`")));
    }
    if !(len.number.is_finite() && len.number > 0.0) {
        return Err(ImageError::Svg(format!("`{raw}` is not a positive size")));
    }
    Ok(len.number)
}
