//! Definite-height overflow bookkeeping shared by the plain ([`super::block`])
//! and rich ([`super::rich`]) block builders: the final reserved height under
//! an overflow policy, the vertical fit of the content inside it
//! ([`fit_vertically`]), and the post-policy overflow warning. ONE home — the
//! two builders once duplicated this sequence (and computed `avail` twice
//! each), which is exactly how a one-sided edit ships.

use shojiku_core::VerticalAlign;
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code};
use shojiku_layout_box::{Insets, clamp_size};

use crate::engine::overflow::exceeds;

use super::super::Ctx;

/// The final reserved block height. Under `clip` the block reserves
/// exactly the authored height (content past it is cut, so there is
/// nothing to grow for). With an authored height and no clip it grows to
/// fit (warn-and-grow). With no authored height it is the padded content
/// height clamped to the min/max bounds (a `minHeight` taller than the
/// text reserves the extra space, which vertical-align distributes).
pub(super) fn block_height(
    box_h: Option<f64>,
    clip: bool,
    padded_h: f64,
    h_bounds: (Option<f64>, Option<f64>),
) -> f64 {
    match box_h {
        Some(h) if clip => h,
        Some(h) => h.max(padded_h),
        None => clamp_size(padded_h, h_bounds.0, h_bounds.1),
    }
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
}

/// Fits `content_h` of content inside the block: the reserved height
/// ([`block_height`] over the padded content height), the content's top
/// edge after `verticalAlign`, and the slack above and below it.
///
/// Vertical alignment distributes the slack inside the content box
/// (`padding.content_h(block_h)`). The content box can be shorter than
/// `content_h`, or 0 tall when `block_h` is below the padding sum: under
/// `clip` (`block_h` is the authored height) and when `maxHeight` clamps an
/// auto height below `padded_h`. `valign_offset` then sets the slack to 0.
/// The slack above the content is `offset` minus the top padding; the
/// slack below it is the rest of the reserved height, floored at 0.
pub(super) fn fit_vertically(
    box_h: Option<f64>,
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
    }
}

impl Ctx<'_, '_> {
    /// Warns `text_overflow` when content still exceeds a definite box
    /// after the overflow policy ran. Suppressed under `clip` — the
    /// author opted in to cutting. `avail` is `None` for auto-height
    /// boxes (they grow, never overflow).
    pub(super) fn warn_block_overflow(&mut self, avail: Option<f64>, content_h: f64, clip: bool) {
        if let Some(avail) = avail
            && exceeds(content_h, avail)
            && !clip
        {
            self.diags.push(
                Diagnostic::new(Code::TextOverflow)
                    .arg("content", content_h)
                    .arg("avail", avail),
            );
        }
    }
}
