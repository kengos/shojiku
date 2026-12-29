//! [`ResolvedBox`]: one item box (`OptBox`) resolved against its parent
//! — margins, padding, and the border-box position/size, with the
//! content-box helpers every item kind shares.

use crate::resolve::{
    clamp_size, resolve_bounds_x, resolve_bounds_y, resolve_edges, resolve_x, resolve_y,
};
use crate::{Basis, Insets};
use shojiku_core::OptBox;
use shojiku_diagnostics::DiagnosticSink;

/// An item's box resolved to pt (border-box sizing). `y` is deliberately
/// absent: vertical placement belongs to the walk (flow cursor, absolute
/// `y`, band offset), not to the box itself.
#[derive(Debug, Clone, Copy)]
pub struct ResolvedBox {
    /// Margins `[top, right, bottom, left]`; may be negative. Sides
    /// authored `auto` resolve to 0 here — their free-space share is
    /// flex placement's job (see [`Self::margin_auto`]).
    pub margin: [f64; 4],
    /// Which margin sides were authored `auto`, same order.
    pub margin_auto: [bool; 4],
    /// Padding `[top, right, bottom, left]`; non-negative by parse.
    pub padding: [f64; 4],
    /// Border-box left edge, absolute (`basis.x` + x offset + left
    /// margin).
    pub x: f64,
    /// Authored border-box width, resolved and **already clamped** to the
    /// min/max width bounds; `None` = unset (context decides: fill via
    /// [`Self::w_or_fill`], or required).
    pub w: Option<f64>,
    /// Authored border-box height, resolved and **already clamped** to the
    /// min/max height bounds; `None` = unset (auto).
    pub h: Option<f64>,
    /// x offset within the parent including the left margin — kept for
    /// the fill-width math.
    dx: f64,
    /// Resolved `(minWidth, maxWidth)` bounds; reapplied to the fill
    /// width in [`Self::w_or_fill`].
    w_bounds: (Option<f64>, Option<f64>),
    /// Resolved `(minHeight, maxHeight)` bounds; reapplied to an
    /// auto height in [`Self::clamp_h`].
    h_bounds: (Option<f64>, Option<f64>),
}

impl ResolvedBox {
    /// Resolves an item box against its parent. All lengths pass the
    /// crate's range caps; out-of-range parts fall back to unset/0 with
    /// a diagnostic.
    pub fn resolve(b: &OptBox, basis: &Basis, diags: &mut impl DiagnosticSink) -> Self {
        let margin = resolve_edges(b.margin.as_ref(), basis, diags);
        let margin_auto = b.margin.map(|m| m.auto_sides()).unwrap_or([false; 4]);
        let padding = resolve_edges(b.padding.as_ref(), basis, diags);
        let dx = resolve_x(b.x, basis, diags).unwrap_or(0.0) + margin[3];
        // Min/max bounds: width against the width basis, height
        // against the height basis, same axis rules as `w`/`h`.
        let w_bounds = resolve_bounds_x(b.min_width, b.max_width, basis, diags);
        let h_bounds = resolve_bounds_y(b.min_height, b.max_height, basis, diags);
        ResolvedBox {
            margin,
            margin_auto,
            padding,
            x: basis.x + dx,
            // Authored sizes are clamped up front so every consumer of
            // `rb.w`/`rb.h` sees the constrained value.
            w: resolve_x(b.w, basis, diags).map(|w| clamp_size(w, w_bounds.0, w_bounds.1)),
            h: resolve_y(b.h, basis, diags).map(|h| clamp_size(h, h_bounds.0, h_bounds.1)),
            dx,
            w_bounds,
            h_bounds,
        }
    }

    /// Border-box width: the authored one (already clamped), or fill the
    /// parent minus the x offset and right margin, floored at `min`
    /// (contexts differ: most fill to ≥ 1pt, repeat cells to ≥ 0), then
    /// clamped to the min/max width bounds.
    pub fn w_or_fill(&self, basis: &Basis, min: f64) -> f64 {
        self.w.unwrap_or_else(|| {
            let fill = (basis.w - self.dx - self.margin[1]).max(min);
            self.clamp_w(fill)
        })
    }

    /// Clamps a width to the min/max width bounds. Authored widths are
    /// clamped at resolve; this is for the use sites that compute a width
    /// themselves ([`Self::w_or_fill`]'s fill, a checkbox's default
    /// square). A no-op when neither bound is set.
    pub fn clamp_w(&self, w: f64) -> f64 {
        clamp_size(w, self.w_bounds.0, self.w_bounds.1)
    }

    /// The authored height, or — when the parent handed one down in
    /// `fill_h` (a `stretch` row's cross size, or a column child's
    /// `flexGrow` share) — that outer height minus this box's vertical
    /// margins, clamped to the `minHeight`/`maxHeight` bounds.
    ///
    /// The height mirror of [`Self::w_or_fill`], and it returns an
    /// `Option` rather than an `f64` because an unsized height without a
    /// cross fill is still genuinely unset: the box takes its content
    /// height, which only the caller can compute. That is why the fill
    /// could not be folded into `resolve_box` — "no authored height" and
    /// "height comes from the parent" are different answers.
    ///
    /// The three conditions are CSS's, in CSS's order (Flexbox §9.4
    /// "Cross Size Determination"): the item takes the handed-down height
    /// only if its own is auto, **neither vertical margin is `auto`**,
    /// and the parent has one to give. An `auto` margin beats alignment
    /// everywhere else in this engine, and this is no exception —
    /// `margin: { top: auto }` on a row child means "push me down", which
    /// filling the row would silently overrule, and on a column child it
    /// is what makes it absorb the free space instead of growing into it.
    /// The result is the used OUTER size, so the margins come off before
    /// the clamp.
    pub fn h_or_fill(&self, basis: &Basis) -> Option<f64> {
        if let Some(h) = self.h {
            return Some(h);
        }
        if self.margin_auto[0] || self.margin_auto[2] {
            return None;
        }
        let outer = basis.fill_h?;
        let fill = self.border_h(outer).max(0.0);
        Some(self.clamp_h(fill))
    }

    /// The border-box height a vertical text wraps its columns at and a
    /// vertical list truncates its entries to (`None`: unlimited): the height
    /// [`Self::h_or_fill`] gives, else `avail` (the height of the region it
    /// sits in; `None` when that is not definite, and 0 counts as not
    /// definite) clamped to the `minHeight`/`maxHeight` bounds. With no
    /// definite height anywhere, a `maxHeight` alone is the limit.
    pub fn limit_h(&self, basis: &Basis, avail: Option<f64>) -> Option<f64> {
        self.h_or_fill(basis).or_else(|| {
            let limit = self.clamp_h(avail.filter(|a| *a > 0.0).unwrap_or(f64::INFINITY));
            limit.is_finite().then_some(limit)
        })
    }

    /// Clamps a height to the min/max height bounds. Authored heights are
    /// clamped at resolve; this is for the use sites that compute a height
    /// themselves ([`Self::h_or_fill`]'s fill, [`Self::auto_h`], a
    /// checkbox's default square). A no-op when neither bound is set.
    pub fn clamp_h(&self, h: f64) -> f64 {
        clamp_size(h, self.h_bounds.0, self.h_bounds.1)
    }

    /// The border-box height an auto box takes from its content: the
    /// content height plus the vertical padding, clamped to the
    /// `minHeight`/`maxHeight` bounds. Content taller than the result
    /// is drawn below the bottom edge of the box (`overflow: visible`).
    pub fn auto_h(&self, content_h: f64) -> f64 {
        self.clamp_h(content_h + self.v_padding())
    }

    /// The border-box height a box is drawn at: the authored one or the
    /// one the parent passes in `Basis.fill_h` ([`Self::h_or_fill`]), else
    /// the one its content gives ([`Self::auto_h`]).
    pub fn used_h(&self, basis: &Basis, content_h: f64) -> f64 {
        self.h_or_fill(basis)
            .unwrap_or_else(|| self.auto_h(content_h))
    }

    /// The resolved `(minHeight, maxHeight)` bounds, for callers
    /// that build the height themselves and cannot go through
    /// [`Self::clamp_h`] as a single value — `text_block` clamps its
    /// auto height *before* distributing vertical-align slack, so a
    /// `minHeight` taller than the text recenters it (CSS parity).
    pub fn h_bounds(&self) -> (Option<f64>, Option<f64>) {
        self.h_bounds
    }

    /// Content-box left edge (border box inset by the left padding).
    pub fn content_x(&self) -> f64 {
        Insets(self.padding).content_x(self.x)
    }

    /// Content-box width for a known border-box width, clamped at 0
    /// since padding may exceed the box.
    pub fn content_w(&self, w: f64) -> f64 {
        Insets(self.padding).content_w(w)
    }

    /// Content-box height for a known border-box height, clamped at 0.
    pub fn content_h(&self, h: f64) -> f64 {
        Insets(self.padding).content_h(h)
    }

    /// Border-box height for a known outer height `outer_h` (the height
    /// that includes the top and bottom margins): `outer_h` minus the top
    /// margin, then minus the bottom margin. Not clamped at 0: a caller
    /// that needs a lower bound applies it to the returned value, as
    /// [`Self::h_or_fill`] does. An `outer_h` that the caller raised to 0
    /// from a negative sum of a border-box height and the two margins
    /// gives a value other than that border-box height.
    pub fn border_h(&self, outer_h: f64) -> f64 {
        outer_h - self.margin[0] - self.margin[2]
    }

    /// Vertical margin sum (top + bottom): what a column child adds to
    /// its border-box height to get its outer height.
    pub fn v_margin(&self) -> f64 {
        self.margin[0] + self.margin[2]
    }

    /// How far the right edge of this box's margin box reaches from
    /// `left`, for a border-box width `w`: `(self.x - left) + w +
    /// self.margin[1]`. `self.x` already includes the left margin, so the
    /// left margin is counted through `self.x`.
    pub fn outer_reach(&self, w: f64, left: f64) -> f64 {
        (self.x - left) + w + self.margin[1]
    }

    /// Vertical padding sum: what an auto height adds around its
    /// content.
    pub fn v_padding(&self) -> f64 {
        Insets(self.padding).vertical()
    }
}

#[cfg(test)]
mod tests;
