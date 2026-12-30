//! Cell assignment for `char_grid`: sequential fill with the school
//! kinsoku rule set, `［＃改ページ］` sheet breaks, large-writing span blocks, and
//! the per-line placement notes. Pure, so hostile inputs are
//! unit-testable without layout plumbing. The `textAlign`/placement
//! end-shift lives in [`align`], the span block placement in [`span`].

mod align;
mod combine;
mod place;
mod span;

pub(super) use align::align_cells;
pub(in crate::engine) use combine::CombinedDigits;
use combine::place_combined;
use place::place_wrapped;
use span::Block;

use std::iter::{self, Enumerate};
use std::slice;
use std::str::Chars;

use shojiku_core::{KinsokuMode, LinePlacement, RubySegment};

/// One placed character: which line and cell it occupies, whether it
/// hangs back into an already-occupied cell (hanging punctuation), how many cells it
/// spans (large-writing), and the placement of its source line.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(in crate::engine) struct CellChar {
    /// 0-based line index across the whole content (sheets slice this).
    /// For a span it is the block's TOP line.
    pub line: usize,
    /// 0-based cell index along the line. For a span it is the block's
    /// first (leftmost) cell.
    pub pos: usize,
    pub ch: char,
    /// tate-chu-yoko: the full digit run sharing this cell (`ch` is its first
    /// digit). `None` = the ordinary one-char cell.
    pub combined: Option<CombinedDigits>,
    /// Drawn in the corner of an occupied cell instead of its own.
    pub hang: bool,
    /// Index into the source segments (ruby association).
    pub seg: usize,
    /// Cells this char spans along each axis (large-writing): `1` = ordinary,
    /// `n` = an n×n block. Uniform within a block row.
    pub scale: usize,
    /// The placement of the source line this char sits on; `None` = the
    /// line uses the item's own `textAlign`. Read by [`align_cells`].
    pub placement: Option<LinePlacement>,
}

impl CellChar {
    /// The cell's drawn text: the combined digit run, or the single char.
    pub fn text(&self) -> String {
        match &self.combined {
            Some(d) => d.text(),
            None => self.ch.to_string(),
        }
    }
}

/// Bounded cell collector: placements past `cap` are counted, not
/// stored, so untrusted content length cannot drive memory.
struct Sink {
    cells: Vec<CellChar>,
    cap: usize,
    overflow: usize,
}

impl Sink {
    fn push(&mut self, cell: CellChar) {
        if self.cells.len() < self.cap {
            self.cells.push(cell);
        } else {
            self.overflow += 1;
        }
    }
}

/// Assigns every content character to a cell, storing at most
/// `max_cells` placements (the rest are counted in the returned
/// overflow). Lines are unbounded here — sheet slicing is the caller's
/// job.
pub(super) fn assign_cells(
    segments: &[RubySegment],
    chars_per_line: usize,
    lines_per_sheet: usize,
    kinsoku: KinsokuMode,
    max_cells: usize,
    combine: Option<u8>,
) -> (Vec<CellChar>, usize) {
    let mut sink = Sink {
        cells: Vec::new(),
        cap: max_cells,
        overflow: 0,
    };
    let fill = Fill {
        cpl: chars_per_line,
        lines: lines_per_sheet,
        kinsoku,
        combine,
    };
    for cell in Cells::new(segments, fill) {
        sink.push(cell);
    }
    (sink.cells, sink.overflow)
}

/// The rules that fill a grid, the same for its whole content.
#[derive(Clone, Copy)]
pub(in crate::engine) struct Fill {
    /// Cells per line, at least 1 (the caller clamps).
    pub cpl: usize,
    /// Lines per sheet.
    pub lines: usize,
    pub kinsoku: KinsokuMode,
    /// The longest digit run that shares one cell; `None` = no run does.
    pub combine: Option<u8>,
}

/// The running fill position.
#[derive(Clone)]
struct Cursor {
    line: usize,
    pos: usize,
    /// No character has been placed on the current source line yet — the
    /// point at which an `Indent` placement offsets the start.
    fresh_line: bool,
}

impl Cursor {
    /// Moves to the head of the next line.
    fn wrap(&mut self) {
        self.line += 1;
        self.pos = 0;
    }
}

/// The cells of a grid's content, one by one, from the first line down:
/// they are in line order and each segment's cells follow one another. A
/// character gives at most one cell. Nothing is stored and lines have no
/// end here, so how much of a content is used is decided by who takes the
/// cells.
///
/// `\n` starts a new line, `\r` is skipped, a segment's `sheet_break` jumps
/// to the next sheet, a segment's `scale` draws its chars as n×n blocks, and
/// a segment's `placement` governs its source line. Scale and indent values
/// are pre-clamped by the caller.
#[derive(Clone)]
pub(in crate::engine) struct Cells<'s> {
    fill: Fill,
    segments: Enumerate<slice::Iter<'s, RubySegment>>,
    /// The segment being read; `None` before the first and between two.
    run: Option<Run<'s>>,
    cur: Cursor,
}

impl<'s> Cells<'s> {
    pub(in crate::engine) fn new(segments: &'s [RubySegment], fill: Fill) -> Self {
        Self {
            fill,
            segments: segments.iter().enumerate(),
            run: None,
            cur: Cursor {
                line: 0,
                pos: 0,
                fresh_line: true,
            },
        }
    }
}

impl Iterator for Cells<'_> {
    type Item = CellChar;

    fn next(&mut self) -> Option<CellChar> {
        loop {
            let Some(run) = &mut self.run else {
                let (seg, segment) = self.segments.next()?;
                self.run = Some(Run::open(seg, segment, &self.fill, &mut self.cur));
                continue;
            };
            if let Some(cell) = run.next_cell(&self.fill, &mut self.cur) {
                return Some(cell);
            }
            run.close(&mut self.cur);
            self.run = None;
        }
    }
}

/// One segment being read.
#[derive(Clone)]
struct Run<'s> {
    segment: &'s RubySegment,
    seg: usize,
    chars: Chars<'s>,
    /// Digits still to be placed one by one, of a run too long to combine.
    digits: usize,
    /// Large writing: where the next block goes.
    block: Option<Block>,
}

impl<'s> Run<'s> {
    /// Moves the cursor to where the segment starts: past a sheet break, to
    /// an indent, and for large writing to its first block row.
    fn open(seg: usize, segment: &'s RubySegment, fill: &Fill, cur: &mut Cursor) -> Self {
        if segment.sheet_break {
            (cur.line, cur.pos) = break_to_sheet(cur.line, cur.pos, fill.lines);
            cur.fresh_line = true;
        }
        if cur.fresh_line
            && let Some(LinePlacement::Indent(n)) = segment.placement
        {
            cur.pos = n.min(fill.cpl.saturating_sub(1));
        }
        Self {
            segment,
            seg,
            chars: segment.text.chars(),
            digits: 0,
            block: segment.scale.map(|scale| Block::open(scale, fill, cur)),
        }
    }

    /// The segment's next cell; `None` once its text is used up.
    fn next_cell(&mut self, fill: &Fill, cur: &mut Cursor) -> Option<CellChar> {
        loop {
            let ch = self.chars.next()?;
            match (ch, &mut self.block) {
                ('\r', _) | ('\n', Some(_)) => {}
                ('\n', None) => {
                    cur.wrap();
                    cur.fresh_line = true;
                }
                (ch, Some(block)) => {
                    return Some(block.place(ch, self.seg, fill, self.segment.placement));
                }
                (ch, None) => return Some(self.place(ch, fill, cur)),
            }
        }
    }

    /// Places one ordinary (non-span) character. A run of 2..=`combine`
    /// consecutive ASCII digits shares one cell; a LONGER run is wholly
    /// uncombined — the CSS `digits` rule — so no suffix of it re-combines.
    fn place(&mut self, ch: char, fill: &Fill, cur: &mut Cursor) -> CellChar {
        let placement = self.segment.placement;
        if let Some(most) = fill.combine
            && ch.is_ascii_digit()
        {
            if self.digits == 0 {
                let rest = self.chars.clone().take_while(char::is_ascii_digit);
                let run = 1 + rest.clone().count();
                let group = (run <= most as usize)
                    .then(|| iter::once(ch).chain(rest).collect::<Vec<_>>())
                    .and_then(|digits| CombinedDigits::new(&digits));
                if let Some(group) = group {
                    self.chars.by_ref().take(run - 1).for_each(drop);
                    return place_combined(cur, group, self.seg, fill, placement);
                }
                self.digits = run;
            }
            self.digits -= 1;
        }
        place_wrapped(cur, ch, self.seg, fill, placement)
    }

    /// Leaves the cursor where the next segment goes on.
    fn close(&self, cur: &mut Cursor) {
        if let Some(block) = &self.block {
            block.close(cur);
        }
    }
}

/// The cursor after a `［＃改ページ］`: the first cell of the next sheet.
/// A break already at a fresh sheet's first cell is a no-op, so leading
/// and consecutive breaks collapse (the `type: page_break` rule, one
/// level down). Saturating: hostile content cannot wrap the line index.
fn break_to_sheet(line: usize, pos: usize, lines_per_sheet: usize) -> (usize, usize) {
    let per_sheet = lines_per_sheet.max(1);
    if pos == 0 && line.is_multiple_of(per_sheet) {
        return (line, pos);
    }
    (next_sheet_start(line, per_sheet), 0)
}

/// The first line of the sheet after the one `line` sits on.
pub(super) fn next_sheet_start(line: usize, per_sheet: usize) -> usize {
    let per_sheet = per_sheet.max(1);
    (line / per_sheet)
        .saturating_add(1)
        .saturating_mul(per_sheet)
}
