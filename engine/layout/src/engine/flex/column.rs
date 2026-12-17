//! The column side of the flex walk: the main-axis `flexGrow` pre-pass
//! (heights measured, then shared) and the per-item main/cross offsets.
//! Distribution math comes from `shojiku-layout-box`.

use shojiku_layout_box::{
    FlexItem, auto_share, gaps_total, hypotheticals_fit, main_spacing, resolve_flex_lengths,
};

use super::super::{Atom, Basis, Ctx};
use super::{FlexKind, FlexSpec, h_auto_shift};

impl<'a, 'b> Ctx<'a, 'b> {
    /// Plans a column's main-axis heights when a child authors
    /// `flexGrow`, returning one basis per flex child.
    ///
    /// A column's MAIN axis is the height, so `flexGrow` there is the
    /// same flexible-length resolution `plan_row` runs on width — with
    /// one difference that decides the whole shape: a row child's basis
    /// is its max-content width, which `max_content_width` computes
    /// without placing anything, while a column child's basis is its
    /// CONTENT HEIGHT, which nothing knows until the child has been laid
    /// out. So this measures once (parked, the `measure_cell` idiom, so
    /// nothing the throwaway placement says reaches the author) and hands
    /// each child its resolved share; the caller then places for real
    /// exactly once.
    ///
    /// Returns `None` — and costs nothing at all, not even the pre-scan's
    /// worth of work — unless the column has a definite height AND some
    /// child of a kind drawn at `Basis.fill_h` (`draws_at_fill_h`) authored
    /// a positive `flexGrow`. Since `flexGrow`
    /// sits at its CSS default of 0, that is every ordinary column: the
    /// default path never doubles a placement.
    ///
    /// GROW ONLY. When the children's hypothetical heights (a grower's
    /// measured height clamped to its bounds, a fixed child's measured
    /// height, `hypotheticals_fit`) do not fit the definite parent's
    /// height, they keep what they measured and this returns `None`.
    /// Shrinking on the ROW axis makes a long line re-wrap and stay
    /// visible; height has no such fallback, so a column shrink would only
    /// clip — and `column` is the default `direction`, so mirroring CSS's
    /// implicit `flex-shrink: 1` here would re-size the children of every
    /// container ever authored. Named as a deviation in
    /// `docs/engine/flex.md`.
    pub(super) fn plan_column(
        &mut self,
        kinds: &[(usize, FlexKind)],
        inner: &Basis,
        spec: &FlexSpec,
        depth: usize,
    ) -> Option<Vec<Basis>> {
        let h = inner.h?;
        let n = kinds.len();
        // Pre-scan, on the authored boxes alone: who can grow at all?
        // A child with an authored height is a fixed slot, exactly as an
        // authored `w` is in a row — its main size is not flexible. So is a
        // child of any kind other than `text`, `container`, `list` and
        // `char_grid` (`draws_at_fill_h`), which are the kinds drawn at
        // `Basis.fill_h`: a checkbox without an authored `h` is
        // the cap-height square clamped to `minHeight`/`maxHeight`
        // (`plan_row` reserves the same square, clamped to `minWidth`/
        // `maxWidth`, as its width). The `flexGrow` of a child without an
        // authored height whose kind is not drawn at `Basis.fill_h` is
        // still sanitized so that an invalid value warns; the weight of
        // that child is 0 whatever the value. The `flexGrow` of a child
        // with an authored height is not sanitized.
        // Sanitizing here rather than after `begin_measure` is what keeps
        // an `invalid_flex_grow` warning reaching the author.
        let mut weights: Vec<f64> = Vec::with_capacity(n);
        for (index, kind) in kinds {
            let b = kind.box_();
            let weight = if b.h.is_some() {
                0.0
            } else {
                let mark = self.enter_item(format!("items[{index}]"));
                let w = self.grow_weight(b.flex_grow.unwrap_or(0.0));
                self.leave_item(mark);
                if kind.draws_at_fill_h() { w } else { 0.0 }
            };
            weights.push(weight);
        }
        if !weights.iter().any(|w| *w > 0.0) {
            return None;
        }
        if !self.spend_reflow(n) {
            return None;
        }
        let gap = self.resolve_y(spec.gap, inner).unwrap_or(0.0).max(0.0);
        let measured = self.measure_column_heights(kinds, inner, depth);
        // A child that produces no atom is not drawn: it cannot grow.
        for (weight, m) in weights.iter_mut().zip(&measured) {
            if m.is_none() {
                *weight = 0.0;
            }
        }
        if !weights.iter().any(|w| *w > 0.0) {
            return None;
        }
        let free = column_free_height(h, gap, measured.iter().flatten().count());
        let items = self.column_flex_items(kinds, inner, &measured, &weights);
        // Grow only: when the heights the children are counted at (a
        // grower's measured height clamped to its bounds, any other child's
        // measured height) do not fit, every child keeps what it measured,
        // and the caller places against the plain parent basis.
        if !hypotheticals_fit(free, &items) {
            return None;
        }
        let shares = resolve_flex_lengths(free, &items);
        Some(
            shares
                .into_iter()
                .zip(&weights)
                .map(|(share, weight)| Basis {
                    // Only a grower is handed a height. Everything else
                    // keeps `fill_h: None` so it takes the content height
                    // it measured, unchanged.
                    fill_h: (*weight > 0.0).then_some(share),
                    ..*inner
                })
                .collect(),
        )
    }

    /// Each child as a `FlexItem` for `resolve_flex_lengths`, counted at the
    /// height it is drawn at. A grower (weight above 0) is its outer
    /// measured height, its grow weight and its `minHeight`/`maxHeight`
    /// bounds. Any other child gets no `fill_h`, so it is drawn at the
    /// height it measured (a `text` whose lines are taller than its
    /// authored `h` is drawn at the height of its lines, above its
    /// `maxHeight` too): `FlexItem::fixed`. A child that produced no atom
    /// is `fixed(0.0)`.
    ///
    /// The bounds are resolved against the CONTAINER, never against the
    /// share being computed — the same reason `plan_row` resolves them
    /// against `inner` and leaves `pct_w` pointing at the container.
    /// `minHeight`/`maxHeight` bound the BORDER box, so each bound gets the
    /// child's top and bottom margins added, matching the outer measured
    /// bases and the outer shares (CSS §9.7 steps 1 and 2 compare outer
    /// sizes, as `plan_row` does with the left and right margins).
    fn column_flex_items(
        &mut self,
        kinds: &[(usize, FlexKind)],
        inner: &Basis,
        measured: &[Option<(f64, f64)>],
        weights: &[f64],
    ) -> Vec<FlexItem> {
        kinds
            .iter()
            .zip(measured)
            .zip(weights)
            .map(|(((index, kind), measured), weight)| {
                let b = kind.box_();
                match measured {
                    Some((basis, margin)) if *weight > 0.0 => {
                        let mark = self.enter_item(format!("items[{index}]"));
                        let bounds = self.resolve_bounds_y(b.min_height, b.max_height, inner);
                        self.leave_item(mark);
                        FlexItem::outer(*basis, *weight, bounds, *margin)
                    }
                    Some((basis, _)) => FlexItem::fixed(*basis),
                    None => FlexItem::fixed(0.0),
                }
            })
            .collect()
    }

    /// Every flex child's outer height and its vertical margins, measured
    /// in a parked placement whose atoms are discarded, as
    /// `(height, top + bottom margin)` pairs, `None` for a child that
    /// produces no atom.
    ///
    /// Mirrors `measure_row_cross`: the placement this makes is not the
    /// one the author gets, so it runs parked and nothing it emits may
    /// escape. The margins come from the measured atom's resolved box
    /// rather than from resolving the child's edges again, which would
    /// push a second `length_out_of_range` diagnostic for an out-of-range
    /// margin. A child that produces no atom is skipped by the
    /// real pass too, so it takes neither height nor a gap.
    fn measure_column_heights(
        &mut self,
        kinds: &[(usize, FlexKind)],
        inner: &Basis,
        depth: usize,
    ) -> Vec<Option<(f64, f64)>> {
        let parked = self.begin_measure();
        let measured = kinds
            .iter()
            .map(|(_, kind)| {
                self.flex_child_atom(*kind, inner, depth).map(|atom| {
                    let margin = atom.rb.map_or(0.0, |rb| rb.v_margin());
                    (atom.height, margin)
                })
            })
            .collect();
        self.end_measure(parked);
        measured
    }

    /// Column main-axis (y) and cross-axis (x) offsets per flex atom:
    /// items stack with `gap`; with a definite parent height, auto
    /// vertical margins absorb the free space, then `justifyContent`
    /// distributes what remains. Cross: a child with an authored width
    /// aligns per `alignItems` / auto horizontal margins (an unsized
    /// child fills — the `stretch` behavior).
    ///
    /// Anything `flexGrow` claimed is already inside `atom.height` by the
    /// time this runs, so the free space here is what growth left over —
    /// which is why CSS's order (grow, then auto margins, then
    /// `justifyContent`) falls out of the pass structure rather than
    /// needing to be sequenced by hand.
    pub(super) fn column_offsets(
        &mut self,
        atoms: &[&Atom],
        inner: &Basis,
        spec: &FlexSpec,
    ) -> Vec<(f64, f64)> {
        let n = atoms.len();
        let gap = self.resolve_y(spec.gap, inner).unwrap_or(0.0).max(0.0);
        let total: f64 = atoms.iter().map(|a| a.height).sum::<f64>() + gaps_total(gap, n);
        let auto_count: usize = atoms
            .iter()
            .map(|a| {
                a.rb.map_or(0, |rb| {
                    rb.margin_auto[0] as usize + rb.margin_auto[2] as usize
                })
            })
            .sum();
        // An auto-height parent has no free space: children just stack.
        let (auto_sh, lead, between) = match inner.h {
            None => (0.0, 0.0, 0.0),
            Some(h) => {
                let free = h - total;
                if auto_count > 0 && free > 0.0 {
                    (auto_share(free, auto_count), 0.0, 0.0)
                } else {
                    let (lead, between) = main_spacing(free, n, spec.justify);
                    (0.0, lead, between)
                }
            }
        };
        let mut offs = Vec::with_capacity(n);
        let mut cur = lead;
        for atom in atoms {
            // Every flex atom kind records its resolved box; `map_or`
            // keeps the (unreachable) no-box default out of a dead arm.
            let auto_top = atom.rb.is_some_and(|rb| rb.margin_auto[0]);
            let auto_bottom = atom.rb.is_some_and(|rb| rb.margin_auto[2]);
            // A child without an authored width fills (stretch): no free
            // cross space. With one, rb.x already contains the left
            // margin; free space is what's right of the border box +
            // right margin.
            let dx = atom
                .rb
                .and_then(|rb| rb.w.map(|w| (rb, w)))
                .map_or(0.0, |(rb, w)| h_auto_shift(&rb, w, inner, spec.align));
            if auto_top {
                cur += auto_sh;
            }
            let dy = cur;
            cur += atom.height;
            if auto_bottom {
                cur += auto_sh;
            }
            cur += gap + between;
            offs.push((dy, dx));
        }
        offs
    }
}

/// The height the column's children share: the column's definite height `h`
/// less the gaps between the `placed` children (those that produced an
/// atom; a child that draws nothing takes no gap).
fn column_free_height(h: f64, gap: f64, placed: usize) -> f64 {
    h - gaps_total(gap, placed)
}
