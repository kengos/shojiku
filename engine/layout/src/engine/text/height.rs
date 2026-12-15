//! Definite-height overflow bookkeeping shared by the plain ([`super::block`])
//! and rich ([`super::rich`]) block builders: the final reserved height under
//! an overflow policy, the vertical fit of the content inside it
//! ([`fit_vertically`]), and the post-policy overflow warning. ONE home — the
//! two builders once duplicated this sequence (and computed `avail` twice
//! each), which is exactly how a one-sided edit ships.

use shojiku_core::VerticalAlign;
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code};
use shojiku_layout_box::{Basis, Insets, ResolvedBox, clamp_size};

use crate::engine::overflow::exceeds;

use super::super::Ctx;

/// Where a horizontal text block's height comes from.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(in crate::engine) enum BoxHeight {
    /// No height: the block takes its padded content height, clamped to
    /// the min/max bounds.
    Auto,
    /// An authored `h` (or a table row / band height): the block grows
    /// past it to fit its content (warn-and-grow).
    Authored(f64),
    /// A height the parent handed down in `Basis::fill_h` (a column's
    /// `flexGrow` share or a `stretch` row's cross size), already clamped
    /// to the bounds by `ResolvedBox::h_or_fill`.
    Filled(f64),
}

impl BoxHeight {
    /// The height of the Authored and Filled variants; `None` for Auto.
    pub(in crate::engine) fn definite(self) -> Option<f64> {
        match self {
            Self::Auto => None,
            Self::Authored(h) | Self::Filled(h) => Some(h),
        }
    }

    /// Authored for `Some`, Auto for `None`.
    pub(in crate::engine) fn authored(h: Option<f64>) -> Self {
        h.map_or(Self::Auto, Self::Authored)
    }

    /// The height of a resolved item box: its authored `h`, else the height the
    /// parent hands down, else none.
    pub(in crate::engine) fn of(rb: &ResolvedBox, basis: &Basis) -> Self {
        match (rb.h, rb.h_or_fill(basis)) {
            (Some(h), _) => Self::Authored(h),
            (None, Some(h)) => Self::Filled(h),
            (None, None) => Self::Auto,
        }
    }
}

/// The final reserved block height, by where the height comes from
/// ([`BoxHeight`]). Under `clip` the block reserves exactly the authored
/// or handed-down height (content past it is cut, so there is nothing to
/// grow for). With an authored height and no clip it grows to fit
/// (warn-and-grow). With a height the parent handed down and no clip it
/// grows to fit too, but only up to the min/max bounds: the handed-down
/// height is already clamped, and the grown height is clamped again, so a
/// `maxHeight` stops the growth and the content overflows the block. With
/// no height it is the padded content height clamped to the min/max
/// bounds (a `minHeight` taller than the text reserves the extra space,
/// which vertical-align distributes).
pub(super) fn block_height(
    box_h: BoxHeight,
    clip: bool,
    padded_h: f64,
    h_bounds: (Option<f64>, Option<f64>),
) -> f64 {
    match box_h {
        BoxHeight::Authored(h) | BoxHeight::Filled(h) if clip => h,
        BoxHeight::Authored(h) => h.max(padded_h),
        BoxHeight::Filled(h) => clamp_size(h.max(padded_h), h_bounds.0, h_bounds.1),
        BoxHeight::Auto => auto_block_height(padded_h, h_bounds),
    }
}

/// The reserved height of a block with no authored height: the padded
/// content height (`padded_h`) clamped to the box's `minHeight` and
/// `maxHeight` (`h_bounds`). The horizontal ([`block_height`]) and the
/// vertical text builders both reserve this height.
pub(super) fn auto_block_height(padded_h: f64, h_bounds: (Option<f64>, Option<f64>)) -> f64 {
    clamp_size(padded_h, h_bounds.0, h_bounds.1)
}

/// Where a horizontal block's content sits inside its reserved height.
pub(super) struct VerticalFit {
    /// The reserved border-box height.
    pub(super) block_h: f64,
    /// The content's top edge, relative to the block top.
    pub(super) offset: f64,
    /// The slack `verticalAlign` leaves above and below the content,
    /// `(top, bottom)`: the values `super::chrome` applies again to each
    /// pagination fragment.
    pub(super) slack: (f64, f64),
    /// The reserved height is below the padded content height. True when a
    /// `maxHeight` caps an auto or handed-down height, and under `clip`
    /// (the block reserves the authored or handed-down height). In both
    /// cases the author chose the height, so the overflow is not warned
    /// about.
    pub(super) capped: bool,
}

/// Fits `content_h` of content inside the block: the reserved height
/// ([`block_height`] over the padded content height, for the Auto,
/// Authored or Filled [`BoxHeight`]), the content's top edge after
/// `verticalAlign`, the slack above and below it, and whether a bound
/// capped the block below its content.
///
/// Vertical alignment distributes the slack inside the content box
/// (`padding.content_h(block_h)`). The content box can be shorter than
/// `content_h`, or 0 tall when `block_h` is below the padding sum: under
/// `clip` (`block_h` is the authored or handed-down height) and when
/// `maxHeight` clamps an auto or handed-down height below `padded_h`.
/// `valign_offset` then sets the slack to 0. The slack above the content
/// is `offset` minus the top padding; the slack below it is the rest of
/// the reserved height, floored at 0.
pub(super) fn fit_vertically(
    box_h: BoxHeight,
    clip: bool,
    content_h: f64,
    padding: Insets,
    h_bounds: (Option<f64>, Option<f64>),
    valign: VerticalAlign,
) -> VerticalFit {
    let padded_h = padding.outer_h(content_h);
    let block_h = block_height(box_h, clip, padded_h, h_bounds);
    let offset = super::valign_offset(valign, padding.top(), padding.content_h(block_h), content_h);
    let slack_top = offset - padding.top();
    VerticalFit {
        block_h,
        offset,
        slack: (slack_top, (block_h - padded_h - slack_top).max(0.0)),
        capped: exceeds(padded_h, block_h),
    }
}

impl Ctx<'_, '_> {
    /// Warns `text_overflow` when content still exceeds a definite box
    /// after the overflow policy ran. Not warned when `suppress` is set:
    /// under `clip` (the author opted in to cutting) and when a `maxHeight`
    /// capped the block ([`VerticalFit::capped`], the author set the
    /// bound). `avail` is `None` for auto-height boxes (they grow, never
    /// overflow).
    pub(super) fn warn_block_overflow(
        &mut self,
        avail: Option<f64>,
        content_h: f64,
        suppress: bool,
    ) {
        if let Some(avail) = avail
            && exceeds(content_h, avail)
            && !suppress
        {
            self.diags.push(
                Diagnostic::new(Code::TextOverflow)
                    .arg("content", content_h)
                    .arg("avail", avail),
            );
        }
    }
}
