//! krilla draw calls: layout items, images (raster + SVG playback),
//! glyph mapping, and geometry/paint conversions at the f32 boundary.

use crate::RenderError;
use crate::paint::affine_transform;
use crate::text::draw_text;
use krilla::color::rgb;
use krilla::geom::{Path, PathBuilder, Size, Transform};
use krilla::image::Image;
use krilla::num::NormalizedF32;
use krilla::paint::{Fill, FillRule, LineCap, LineJoin, Stroke, StrokeDash};
use krilla::surface::Surface;
use krilla::text::Font;
use shojiku_image::{AssetKind, AssetStore, PathCmd, RasterFormat, SvgTree};
use shojiku_layout::{
    ClipShape, Corners, Dash, FontFace, ImageShape, LayoutItem, MAX_CLIP_DEPTH, VisibleStroke,
    rect_cmds, rounded_rect_cmds, visible_stroke,
};
use std::collections::HashMap;

pub(crate) fn draw_item(
    surface: &mut Surface<'_>,
    item: &LayoutItem,
    embedded: &HashMap<String, (&FontFace, Font)>,
    assets: &AssetStore,
    clip_depth: usize,
) -> Result<(), RenderError> {
    match item {
        LayoutItem::Clip(clip) => {
            let Some(path) = clip_path(clip, clip_depth) else {
                return Ok(());
            };
            surface.push_clip_path(&path, &FillRule::NonZero);
            // Pop the clip even when a child errors, so the surface
            // state stays balanced before the error propagates.
            let result = clip
                .items
                .iter()
                .try_for_each(|child| draw_item(surface, child, embedded, assets, clip_depth + 1));
            surface.pop();
            return result;
        }
        LayoutItem::Text(block) => draw_text(surface, block, embedded)?,
        LayoutItem::Rect(shape) => {
            let fill = shape.fill.map(|color| solid_fill(color, shape.opacity));
            let stroke = shape.stroke.and_then(|color| {
                shape_stroke(color, shape.stroke_width, shape.dash, shape.opacity)
            });
            let path = box_path(shape.x, shape.y, shape.w, shape.h, shape.radius);
            paint_path(surface, path, fill, stroke);
        }
        LayoutItem::Line(shape) => {
            let stroke = shape_stroke(shape.color, shape.width, shape.dash, shape.opacity);
            let path = line_path(shape.x1, shape.y1, shape.x2, shape.y2);
            paint_path(surface, path, None, stroke);
        }
        LayoutItem::Image(shape) => draw_image_shape(surface, shape, assets)?,
        LayoutItem::Path(shape) => {
            let fill = shape.fill.map(|color| solid_fill(color, shape.opacity));
            let stroke = shape
                .stroke
                .and_then(|color| shape_stroke(color, shape.stroke_width, None, shape.opacity))
                .map(rounded);
            paint_path(surface, svg_path(&shape.cmds), fill, stroke);
        }
    }
    Ok(())
}

/// The outline that `clip` clips its items to, at `depth` enclosing clip
/// groups; `None` when nothing in the group is drawn. Fail closed (per the
/// tree contract): a degenerate, non-finite, or too-deeply-nested clip group
/// draws NOTHING — drawing unclipped would leak content the author hid.
pub(crate) fn clip_path(clip: &ClipShape, depth: usize) -> Option<Path> {
    if depth >= MAX_CLIP_DEPTH
        || !(clip.w.is_finite() && clip.w > 0.0 && clip.h.is_finite() && clip.h > 0.0)
    {
        return None;
    }
    box_path(clip.x, clip.y, clip.w, clip.h, clip.radius)
}

/// Paints `path` with `fill`, then `stroke`. With neither it draws nothing:
/// krilla fills a path black when it is given no fill and no stroke. A
/// degenerate path (NaN from hostile metrics) is skipped rather than
/// written into the PDF.
fn paint_path(
    surface: &mut Surface<'_>,
    path: Option<Path>,
    fill: Option<Fill>,
    stroke: Option<Stroke>,
) {
    let Some(path) = path else { return };
    if fill.is_none() && stroke.is_none() {
        return;
    }
    surface.set_fill(fill);
    surface.set_stroke(stroke);
    surface.draw_path(&path);
}

/// Draws one placed image (raster embed or SVG vector playback).
pub(crate) fn draw_image_shape(
    surface: &mut Surface<'_>,
    shape: &ImageShape,
    assets: &AssetStore,
) -> Result<(), RenderError> {
    let asset = assets
        .get(&shape.asset_id)
        .ok_or_else(|| RenderError::UnknownAsset(shape.asset_id.clone()))?;
    // Layout only emits positive finite rects, but a hand-built tree
    // could carry a degenerate one; skip instead of corrupting the PDF.
    if !(shape.w.is_finite() && shape.w > 0.0 && shape.h.is_finite() && shape.h > 0.0) {
        return Ok(());
    }
    // `opacity` applies to the whole image as a group: push a base alpha
    // that composites the raster/vector as one unit, so overlapping SVG
    // paths don't double-blend at their seams. `1.0` needs no push.
    let translucent = shape.opacity < 1.0;
    if translucent {
        surface.push_opacity(norm_opacity(shape.opacity));
    }
    match &asset.kind {
        AssetKind::Raster { format, bytes, .. } => {
            let data: krilla::Data = bytes.clone().into();
            let image = match format {
                RasterFormat::Png => Image::from_png(data, true),
                RasterFormat::Jpeg => Image::from_jpeg(data, true),
                RasterFormat::Gif => Image::from_gif(data, true),
                RasterFormat::Webp => Image::from_webp(data, true),
            }
            .map_err(|reason| bad_image_error(&shape.asset_id, &reason))?;
            // Positive finite w/h always form a valid Size, but krilla
            // returns an Option; treat the impossible case as a skip.
            if let Some(size) = Size::from_wh(shape.w as f32, shape.h as f32) {
                surface.push_transform(&Transform::from_translate(shape.x as f32, shape.y as f32));
                surface.draw_image(image, size);
                surface.pop();
            }
        }
        AssetKind::Svg(tree) => draw_svg(surface, tree, shape),
    }
    if translucent {
        surface.pop();
    }
    Ok(())
}

/// Plays back a parsed SVG tree, scaled from viewBox units into the
/// shape's rect. The single pushed transform also scales stroke widths,
/// matching how SVG renders under a scaling CTM.
pub(crate) fn draw_svg(surface: &mut Surface<'_>, tree: &SvgTree, shape: &ImageShape) {
    surface.push_transform(&affine_transform(
        &tree.viewbox_to_box(shape.x, shape.y, shape.w, shape.h),
    ));
    for path in &tree.paths {
        let fill = path.fill.as_ref().map(crate::paint::svg_fill);
        let stroke = path
            .stroke
            .and_then(|color| shape_stroke(color, path.stroke_width, None, 1.0));
        paint_path(surface, svg_path(&path.cmds), fill, stroke);
    }
    surface.pop();
}

/// Builds a krilla path from flattened SVG commands; `None` when the
/// command list forms no drawable path.
pub(crate) fn svg_path(cmds: &[PathCmd]) -> Option<Path> {
    let mut pb = PathBuilder::new();
    for cmd in cmds {
        match *cmd {
            PathCmd::MoveTo(x, y) => pb.move_to(x as f32, y as f32),
            PathCmd::LineTo(x, y) => pb.line_to(x as f32, y as f32),
            PathCmd::CurveTo(x1, y1, x2, y2, x, y) => pb.cubic_to(
                x1 as f32, y1 as f32, x2 as f32, y2 as f32, x as f32, y as f32,
            ),
            PathCmd::Close => pb.close(),
        }
    }
    pb.finish()
}

/// Maps a krilla image rejection. Named so the error path is directly
/// unit-testable.
pub(crate) fn bad_image_error(id: &str, reason: &str) -> RenderError {
    RenderError::BadImage {
        id: id.to_string(),
        reason: reason.to_string(),
    }
}

/// Builds a closed rectangle path; `None` for degenerate coordinates.
pub(crate) fn rect_path(x: f64, y: f64, w: f64, h: f64) -> Option<Path> {
    svg_path(&rect_cmds(x, y, w, h))
}

/// The outline of a box: the plain rectangle when the corners are
/// square, else the layout-built rounded path. Keeping both behind one
/// call means the fill, the stroke and the clip of a rounded box all
/// follow exactly the same curve.
pub(crate) fn box_path(x: f64, y: f64, w: f64, h: f64, radius: Corners) -> Option<Path> {
    if radius.is_square() {
        return rect_path(x, y, w, h);
    }
    svg_path(&rounded_rect_cmds(x, y, w, h, radius))
}

/// Builds a single segment path; `None` for degenerate coordinates.
pub(crate) fn line_path(x1: f64, y1: f64, x2: f64, y2: f64) -> Option<Path> {
    let mut pb = PathBuilder::new();
    pb.move_to(x1 as f32, y1 as f32);
    pb.line_to(x2 as f32, y2 as f32);
    pb.finish()
}

/// A solid fill at the given paint alpha (`opacity`). Layout clamps
/// opacity to `0..=1`; the guard covers hand-built trees.
pub(crate) fn solid_fill(color: (f32, f32, f32), opacity: f32) -> Fill {
    Fill {
        paint: rgb_color(color).into(),
        opacity: norm_opacity(opacity),
        rule: Default::default(),
    }
}

pub(crate) fn solid_stroke(color: (f32, f32, f32), width: f64, opacity: f32) -> Stroke {
    Stroke {
        paint: rgb_color(color).into(),
        width: width as f32,
        opacity: norm_opacity(opacity),
        ..Default::default()
    }
}

/// The krilla stroke for a stroke of the layout tree or of an SVG path;
/// `None` when [`visible_stroke`] says it paints nothing.
fn shape_stroke(
    color: (f32, f32, f32),
    width: f64,
    dash: Option<Dash>,
    opacity: f32,
) -> Option<Stroke> {
    let VisibleStroke { width, dash } = visible_stroke(width, dash)?;
    Some(Stroke {
        dash: dash.map(|lengths| StrokeDash {
            array: lengths.to_vec(),
            offset: 0.0,
        }),
        ..solid_stroke(color, width.into(), opacity)
    })
}

/// `stroke` with round caps and joins, for form-mark paths (`ellipse`,
/// `checkbox` check) — butt caps / miter joins read as broken there.
fn rounded(stroke: Stroke) -> Stroke {
    Stroke {
        line_cap: LineCap::Round,
        line_join: LineJoin::Round,
        ..stroke
    }
}

fn norm_opacity(opacity: f32) -> NormalizedF32 {
    NormalizedF32::new(opacity.clamp(0.0, 1.0)).unwrap_or(NormalizedF32::ONE)
}

pub(crate) fn rgb_color((r, g, b): (f32, f32, f32)) -> rgb::Color {
    rgb::Color::new(channel(r), channel(g), channel(b))
}

/// Layout colors are 0..=1 floats (hex-derived, so exact multiples of
/// 1/255); krilla takes 8-bit channels.
pub(crate) fn channel(value: f32) -> u8 {
    (value.clamp(0.0, 1.0) * 255.0).round() as u8
}
