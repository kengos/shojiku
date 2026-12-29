//! Whole-item translation over the layout tree: shifting positioned
//! items vertically (flow cursor, margins) and horizontally (flex
//! placement), recursing into clip groups. The items are taken by value
//! and moved in place; a caller that keeps its own copy clones first.

use crate::tree::LayoutItem;

pub(super) fn translate(mut items: Vec<LayoutItem>, dy: f64) -> Vec<LayoutItem> {
    move_down(&mut items, dy);
    items
}

/// Horizontal companion to [`translate`]: flex placement shifts whole
/// atoms sideways (cross-axis alignment in a column, main-axis
/// placement in a row).
pub(super) fn translate_x(mut items: Vec<LayoutItem>, dx: f64) -> Vec<LayoutItem> {
    move_right(&mut items, dx);
    items
}

fn move_down(items: &mut [LayoutItem], dy: f64) {
    for item in items {
        match item {
            LayoutItem::Text(t) => {
                for line in &mut t.lines {
                    line.y += dy;
                }
            }
            LayoutItem::Rect(r) => r.y += dy,
            LayoutItem::Line(l) => {
                l.y1 += dy;
                l.y2 += dy;
            }
            LayoutItem::Image(i) => i.y += dy,
            LayoutItem::Path(p) => p.offset(0.0, dy),
            LayoutItem::Clip(c) => {
                c.y += dy;
                move_down(&mut c.items, dy);
            }
        }
    }
}

fn move_right(items: &mut [LayoutItem], dx: f64) {
    for item in items {
        match item {
            LayoutItem::Text(t) => {
                for line in &mut t.lines {
                    line.x += dx;
                }
            }
            LayoutItem::Rect(r) => r.x += dx,
            LayoutItem::Line(l) => {
                l.x1 += dx;
                l.x2 += dx;
            }
            LayoutItem::Image(i) => i.x += dx,
            LayoutItem::Path(p) => p.offset(dx, 0.0),
            LayoutItem::Clip(c) => {
                c.x += dx;
                move_right(&mut c.items, dx);
            }
        }
    }
}
