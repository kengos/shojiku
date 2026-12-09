//! [`Insets`]: the four padding sides of a box and the content-box
//! quantities derived from them (content left edge, width and height, the
//! height with padding added back). `ResolvedBox` and the four text block
//! builders (`text_block`, `rich_block`, `vertical_text_block`,
//! `vertical_rich_block`) compute these quantities with `Insets` instead of
//! indexing `padding[i]`.

/// Padding `[top, right, bottom, left]` (CSS order) in pt.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Insets(pub [f64; 4]);

impl Insets {
    /// The top padding.
    pub fn top(&self) -> f64 {
        self.0[0]
    }

    /// The content box's left edge for a border box whose left edge is `x`
    /// (`x` plus the left padding).
    pub fn content_x(&self, x: f64) -> f64 {
        x + self.0[3]
    }

    /// The content box's width for a border-box width `w`: `w` minus the
    /// left then the right padding, floored at 0 because padding may
    /// exceed the box.
    pub fn content_w(&self, w: f64) -> f64 {
        (w - self.0[3] - self.0[1]).max(0.0)
    }

    /// The content box's height for a border-box height `h`: `h` minus the
    /// top then the bottom padding, floored at 0 because padding may
    /// exceed the box.
    pub fn content_h(&self, h: f64) -> f64 {
        (h - self.0[0] - self.0[2]).max(0.0)
    }

    /// The border-box height for a content height `content_h`: `content_h`
    /// plus the top then the bottom padding, added in that order.
    pub fn outer_h(&self, content_h: f64) -> f64 {
        content_h + self.0[0] + self.0[2]
    }

    /// The sum of the top and bottom padding.
    pub fn vertical(&self) -> f64 {
        self.0[0] + self.0[2]
    }
}

#[cfg(test)]
mod tests;
