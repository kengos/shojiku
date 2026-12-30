//! `<linearGradient>` / `<radialGradient>` support: fit a gradient of the
//! document (`gradient/table.rs`) to a path's bounding box, as a
//! backend-neutral [`SvgPaint`]. Coordinates resolve to a local space (unit
//! square for `objectBoundingBox`, user units for `userSpaceOnUse`) paired
//! with a `local -> viewBox` affine, so the renderers reuse the same
//! viewBox->box scale they apply to paths.

use std::sync::Arc;

use super::Warnings;
use super::bound::{Bound, GRADIENT_DROPPED};
use super::paint::{GradientStop, LinearGradient, RadialGradient, SpreadMode, SvgPaint};
use super::style::Affine;

mod parse;
mod table;

use table::GradientDef;
pub(super) use table::{Gradients, collect};

/// A gradient coordinate: a plain number or a percentage (kept as a
/// `0..=1` fraction) — the two resolve differently under `userSpaceOnUse`.
#[derive(Debug, Clone, Copy)]
pub(super) enum Coord {
    Num(f64),
    Pct(f64),
}

/// The gradient coordinate system.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum Units {
    /// Coordinates are user-space values (`%` is of the viewBox).
    User,
    /// Coordinates are fractions of the filled path's bounding box.
    Bbox,
}

/// Kind-specific geometry, each coordinate optional (defaulted at resolve).
#[derive(Debug, Clone)]
pub(super) enum Kind {
    Linear {
        x1: Option<Coord>,
        y1: Option<Coord>,
        x2: Option<Coord>,
        y2: Option<Coord>,
    },
    Radial {
        cx: Option<Coord>,
        cy: Option<Coord>,
        r: Option<Coord>,
        fx: Option<Coord>,
        fy: Option<Coord>,
    },
}

/// Resolves a fill with the gradient at `index` of `gradients` against the
/// filled path's `bbox` (`(min_x, min_y, w, h)` in viewBox coords, `None`
/// when degenerate) and the document `view` size. `None` = nothing to paint
/// (a gradient without stops is skipped, like a `fill: none`).
pub(super) fn resolve(
    gradients: &Gradients,
    index: usize,
    ctm: &Affine,
    bbox: Option<(f64, f64, f64, f64)>,
    view: (f64, f64),
    bound: Bound,
    warnings: &mut Warnings,
) -> Option<SvgPaint> {
    let def = gradients.def(index);
    let stops = gradients.stops(index, warnings);
    let (transform, dims) = space(def, ctm, bbox, view, warnings)?;
    if stops.is_empty() {
        return None;
    }
    let row = transform.to_row();
    let limit = bound.gradient_limit();
    let assemble = |frame| {
        build(
            &def.kind,
            def.units,
            frame,
            def.spread,
            stops.clone(),
            dims,
            limit,
        )
    };
    // The rebased geometry first; when a small linear part makes the
    // rebased points large, the geometry as authored may still fit.
    let paint = assemble(rebase(def.units, row)).or_else(|| assemble((row, (0.0, 0.0))));
    if paint.is_none() {
        warnings.push(GRADIENT_DROPPED);
    }
    paint
}

/// Whether the local->viewBox affine and every local point and radius of
/// a gradient are finite and at most `limit` from zero
/// ([`Bound::gradient_limit`]).
fn within(points: &[f64], transform: &[f64; 6], limit: f64) -> bool {
    points
        .iter()
        .chain(transform)
        .all(|&v| v.is_finite() && v.abs() <= limit)
}

/// The local->viewBox affine and the per-axis dims used to resolve
/// coordinates. `None` when an `objectBoundingBox` gradient has no usable
/// box.
fn space(
    def: &GradientDef,
    ctm: &Affine,
    bbox: Option<(f64, f64, f64, f64)>,
    view: (f64, f64),
    warnings: &mut Warnings,
) -> Option<(Affine, (f64, f64))> {
    match def.units {
        Units::User => Some((ctm.then(&def.transform), view)),
        Units::Bbox => {
            let (mx, my, w, h) = bbox
                .filter(|&(_, _, w, h)| w > 0.0 && h > 0.0)
                .or_else(|| {
                    warnings.push("gradient on an empty shape ignored");
                    None
                })?;
            let bbox_map = Affine::from_row(w, 0.0, 0.0, h, mx, my);
            // Unit-square coordinates; gradientTransform applies in that space.
            Some((bbox_map.then(&def.transform), (1.0, 1.0)))
        }
    }
}

/// Assembles the final [`SvgPaint`] from the geometry + normalized
/// stops; `None` when that geometry is not [`within`] `limit`. `frame` is
/// the local -> viewBox affine and the shift added to every local point
/// (see [`rebase`]).
fn build(
    kind: &Kind,
    units: Units,
    frame: ([f64; 6], (f64, f64)),
    spread: SpreadMode,
    stops: Arc<[GradientStop]>,
    dims: (f64, f64),
    limit: f64,
) -> Option<SvgPaint> {
    let (transform, (qx, qy)) = frame;
    let local = |c: Option<Coord>, default: Coord, dim: f64, shift: f64| {
        coord_local(c.unwrap_or(default), units, dim) + shift
    };
    let lx = |c, default| local(c, default, dims.0, qx);
    let ly = |c, default| local(c, default, dims.1, qy);
    match *kind {
        Kind::Linear { x1, y1, x2, y2 } => {
            let g = LinearGradient {
                x1: lx(x1, Coord::Pct(0.0)),
                y1: ly(y1, Coord::Pct(0.0)),
                x2: lx(x2, Coord::Pct(1.0)),
                y2: ly(y2, Coord::Pct(0.0)),
                transform,
                spread,
                stops,
            };
            within(&[g.x1, g.y1, g.x2, g.y2], &g.transform, limit).then_some(SvgPaint::Linear(g))
        }
        Kind::Radial { cx, cy, r, fx, fy } => {
            let cxl = lx(cx, Coord::Pct(0.5));
            let cyl = ly(cy, Coord::Pct(0.5));
            let g = RadialGradient {
                cx: cxl,
                cy: cyl,
                cr: local(r, Coord::Pct(0.5), dims.0, 0.0),
                fx: fx.map_or(cxl, |c| lx(Some(c), c)),
                fy: fy.map_or(cyl, |c| ly(Some(c), c)),
                fr: 0.0,
                transform,
                spread,
                stops,
            };
            within(&[g.cx, g.cy, g.cr, g.fx, g.fy, g.fr], &g.transform, limit)
                .then_some(SvgPaint::Radial(g))
        }
    }
}

/// Moves the translation of a `userSpaceOnUse` gradient's local -> viewBox
/// affine into its local points, computed in `f64`: for the affine
/// `[a c e; b d f]` with linear part `L`, the shift is `q = L⁻¹·(e, f)`, and
/// `L·(p + q) = L·p + (e, f)`, so every point maps where it did. Returns
/// the affine without its translation and `q`.
///
/// The translation of a `userSpaceOnUse` affine carries the viewBox origin
/// (subtracted by the parser) and any group translation, and so do the
/// gradient's own user-unit points; checked separately, both can exceed
/// the gradient limit while the gradient lies inside the viewBox. An
/// `objectBoundingBox` affine is built from already-translated path
/// coordinates, and a singular linear part has no inverse: both are kept
/// as they are.
fn rebase(units: Units, t: [f64; 6]) -> ([f64; 6], (f64, f64)) {
    let [a, b, c, d, e, f] = t;
    let det = a * d - b * c;
    if units == Units::Bbox || !(det.is_finite() && det != 0.0) {
        return (t, (0.0, 0.0));
    }
    let q = ((d * e - c * f) / det, (a * f - b * e) / det);
    ([a, b, c, d, 0.0, 0.0], q)
}

/// Resolves a coordinate to a local value: fractions under `objectBounding-
/// Box`, user units (with `%` of the axis dim) under `userSpaceOnUse`.
fn coord_local(c: Coord, units: Units, dim: f64) -> f64 {
    match (units, c) {
        (Units::Bbox, Coord::Num(n) | Coord::Pct(n)) => n,
        (Units::User, Coord::Num(n)) => n,
        (Units::User, Coord::Pct(p)) => p * dim,
    }
}
