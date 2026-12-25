//! Link annotations: walks a laid-out page and emits one krilla
//! link annotation per linked run/line rect (text) or draw box (image).
//! Layout already resolved and gated every URL — this walk only maps
//! geometry the renderer draws anyway, cut to what the clip groups around
//! it leave visible; a rect with no area left, or one krilla cannot
//! represent (non-finite), emits nothing (fail closed).

use crate::draw::clip_path;
use krilla::action::{Action, LinkAction};
use krilla::annotation::{Annotation, LinkAnnotation, Target};
use krilla::geom::Rect;
use shojiku_layout::{ClipShape, LayoutItem, TextBlock};

/// Collects the link annotations of `items`, which `clip_depth` clip groups
/// enclose and leave visible in `area` (`None`: no group encloses them). A
/// group that draws nothing is skipped, as in drawing — content that draws
/// as nothing must not stay clickable.
pub(crate) fn collect_annotations(
    items: &[LayoutItem],
    clip_depth: usize,
    area: Option<Rect>,
    out: &mut Vec<Annotation>,
) {
    for item in items {
        match item {
            LayoutItem::Clip(clip) => {
                if let Some(inner) = clip_area(clip, clip_depth, area) {
                    collect_annotations(&clip.items, clip_depth + 1, Some(inner), out);
                }
            }
            LayoutItem::Text(block) => text_annotations(block, area, out),
            LayoutItem::Image(shape) => {
                if let Some(url) = &shape.link {
                    push_link(shape.x, shape.y, shape.w, shape.h, area, url, out);
                }
            }
            // Shapes carry no links (a mark is not a hyperlink target).
            LayoutItem::Rect(_) | LayoutItem::Line(_) | LayoutItem::Path(_) => {}
        }
    }
}

/// The area visible inside `clip`, a group that `depth` groups enclose and
/// `area` limits; `None` when nothing in it is visible. A rounded group counts
/// as the rectangle around it, because an annotation is a rectangle.
fn clip_area(clip: &ClipShape, depth: usize, area: Option<Rect>) -> Option<Rect> {
    clip_path(clip, depth)?;
    visible_part(edge_rect(clip.x, clip.y, clip.w, clip.h)?, area)
}

/// The rectangle of a box, or `None` when an `f32` edge is not finite or the
/// size is negative. A clip group and a link both take their edges from here:
/// each edge is summed before the cast, as the drawn outline sums it, so two
/// boxes that only touch share the edge exactly and leave no sliver between.
fn edge_rect(x: f64, y: f64, w: f64, h: f64) -> Option<Rect> {
    Rect::from_ltrb(x as f32, y as f32, (x + w) as f32, (y + h) as f32)
}

/// The part of `rect` inside `area` (all of it when there is none); `None`
/// when that part has no width or no height.
fn visible_part(rect: Rect, area: Option<Rect>) -> Option<Rect> {
    let part = match area {
        None => rect,
        Some(area) => Rect::from_ltrb(
            rect.left().max(area.left()),
            rect.top().max(area.top()),
            rect.right().min(area.right()),
            rect.bottom().min(area.bottom()),
        )?,
    };
    (part.width() > 0.0 && part.height() > 0.0).then_some(part)
}

/// One annotation per linked run, over the rectangle `run_box` gives.
/// `line_runs` (horizontal block) and `column_runs` (vertical block) set the
/// block's link on the implicit run of a plain line, so plain and rich blocks
/// are annotated by the same loop.
fn text_annotations(block: &TextBlock, area: Option<Rect>, out: &mut Vec<Annotation>) {
    // Fast path: the common linkless block allocates no run views.
    let linkless = block.link.is_none()
        && block
            .lines
            .iter()
            .all(|line| line.runs.iter().all(|run| run.link.is_none()));
    if linkless {
        return;
    }
    for line in &block.lines {
        let runs = if block.vertical.is_some() {
            block.column_runs(line)
        } else {
            block.line_runs(line)
        };
        for run in runs {
            if let Some(url) = run.link {
                let b = block.run_box(&run);
                push_link(b.x, b.y, b.w, b.h, area, url, out);
            }
        }
    }
}

/// Maps the part of one activation rect inside `area` to a borderless
/// URI-action annotation. krilla shares the layout tree's coordinate system
/// (pt, top-left, y-down) and flips to PDF coordinates itself at
/// serialization.
fn push_link(
    x: f64,
    y: f64,
    w: f64,
    h: f64,
    area: Option<Rect>,
    url: &str,
    out: &mut Vec<Annotation>,
) {
    let Some(rect) = edge_rect(x, y, w, h).and_then(|rect| visible_part(rect, area)) else {
        return;
    };
    let target = Target::Action(Action::Link(LinkAction::new(url.to_string())));
    out.push(LinkAnnotation::new(rect, target).into());
}

#[cfg(test)]
mod tests;
