//! Link annotations: walks a laid-out page and emits one krilla
//! link annotation per linked run/line rect (text) or draw box (image).
//! Layout already resolved and gated every URL — this walk only maps
//! geometry the renderer draws anyway; a rect krilla cannot represent
//! (non-finite/degenerate) emits nothing (fail closed).

use krilla::action::{Action, LinkAction};
use krilla::annotation::{Annotation, LinkAnnotation, Target};
use krilla::geom::Rect;
use shojiku_layout::{LayoutItem, MAX_CLIP_DEPTH, TextBlock};

/// Collects the page's link annotations, recursing into clip groups with
/// the same depth cap and degenerate-rect guard as drawing — content that
/// draws as nothing must not stay clickable.
pub(crate) fn collect_annotations(
    items: &[LayoutItem],
    clip_depth: usize,
    out: &mut Vec<Annotation>,
) {
    for item in items {
        match item {
            LayoutItem::Clip(clip) => {
                if clip_depth >= MAX_CLIP_DEPTH
                    || !(clip.w.is_finite() && clip.w > 0.0 && clip.h.is_finite() && clip.h > 0.0)
                {
                    continue;
                }
                collect_annotations(&clip.items, clip_depth + 1, out);
            }
            LayoutItem::Text(block) => text_annotations(block, out),
            LayoutItem::Image(shape) => {
                if let Some(url) = &shape.link {
                    push_link(shape.x, shape.y, shape.w, shape.h, url, out);
                }
            }
            // Shapes carry no links (a mark is not a hyperlink target).
            LayoutItem::Rect(_) | LayoutItem::Line(_) | LayoutItem::Path(_) => {}
        }
    }
}

/// One annotation per linked run, over the rectangle `run_box` gives.
/// `line_runs` (horizontal block) and `column_runs` (vertical block) set the
/// block's link on the implicit run of a plain line, so plain and rich blocks
/// are annotated by the same loop.
fn text_annotations(block: &TextBlock, out: &mut Vec<Annotation>) {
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
                push_link(b.x, b.y, b.w, b.h, url, out);
            }
        }
    }
}

/// Maps one activation rect to a borderless URI-action annotation.
/// krilla shares the layout tree's coordinate system (pt, top-left,
/// y-down) and flips to PDF coordinates itself at serialization.
fn push_link(x: f64, y: f64, w: f64, h: f64, url: &str, out: &mut Vec<Annotation>) {
    // krilla accepts zero-sized rects; gate them (and non-finite input)
    // here so a hostile tree cannot mint pointless/undefined annotations.
    if !(x.is_finite() && y.is_finite() && w.is_finite() && w > 0.0 && h.is_finite() && h > 0.0) {
        return;
    }
    // Second layer: values finite in f64 can still overflow the f32 cast.
    let Some(rect) = Rect::from_xywh(x as f32, y as f32, w as f32, h as f32) else {
        return;
    };
    let target = Target::Action(Action::Link(LinkAction::new(url.to_string())));
    out.push(LinkAnnotation::new(rect, target).into());
}

#[cfg(test)]
mod tests;
