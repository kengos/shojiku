//! Non-text cell rendering: `type: qr_code` / `type: image` columns
//! draw into the cell box (decoration + centered media), scaling to the
//! row height rather than driving it.

use crate::tree::LayoutItem;
use shojiku_core::{EcLevel, ImageFit};
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code};
use shojiku_layout_box::centered_start;

use super::super::Ctx;
use super::super::image_fit::{fitted_image_item, fitted_size};
use super::geom::cell_inset;
use super::rows::Cell;

impl<'a, 'b> Ctx<'a, 'b> {
    /// Cell decoration + the padded inner box; `None` when the inner box
    /// is degenerate (decoration only, nothing else to draw).
    fn cell_inner(
        &mut self,
        cell: &Cell<'_, '_>,
        cx: f64,
        row_h: f64,
        padding: f64,
        items: &mut Vec<LayoutItem>,
    ) -> Option<(f64, f64)> {
        self.push_decoration(items, &cell.computed, cx, cell.width, row_h);
        let cw = cell_inset(cell.width, padding);
        let ch = cell_inset(row_h, padding);
        (cw.is_finite() && cw > 0.0 && ch.is_finite() && ch > 0.0).then_some((cw, ch))
    }

    /// Draws a qr cell (geometry = `(cell x, row height, padding)`): the
    /// code square scales to the smaller inner dimension, centered.
    pub(super) fn cell_qr(
        &mut self,
        cell: &Cell<'_, '_>,
        content: &str,
        (cx, row_h, padding): (f64, f64, f64),
        items: &mut Vec<LayoutItem>,
    ) {
        let Some((cw, ch)) = self.cell_inner(cell, cx, row_h, padding, items) else { return };
        let side = cw.min(ch);
        self.qr_modules(
            content,
            EcLevel::default(),
            centered_start(cx + padding, cw, side),
            centered_start(padding, ch, side),
            side,
            items,
        );
    }

    /// Draws an image cell (geometry as in [`Self::cell_qr`]): the
    /// per-element asset fits the padded cell box; `cover`/`none`
    /// overflow is clipped, and an SVG is clipped whatever the fit
    /// (its paths may leave the `viewBox` — `Asset::clips_to_viewport`).
    pub(super) fn cell_image(
        &mut self,
        cell: &Cell<'_, '_>,
        asset_id: &str,
        fit: ImageFit,
        (cx, row_h, padding): (f64, f64, f64),
        items: &mut Vec<LayoutItem>,
    ) {
        let Some((cw, ch)) = self.cell_inner(cell, cx, row_h, padding, items) else { return };
        let Some(asset) = self.input.assets.and_then(|assets| assets.get(asset_id)) else {
            self.diags
                .push(Diagnostic::new(Code::MissingAsset).arg("key", asset_id));
            return;
        };
        let (dw, dh) = fitted_size(fit, asset.intrinsic_size(), cw, ch, &mut self.diags);
        let clips_to_viewport = asset.clips_to_viewport();
        let opacity = self.sane_opacity(cell.computed.opacity);
        items.push(fitted_image_item(
            asset_id.to_string(),
            (dw, dh),
            clips_to_viewport,
            (cx + padding, padding, cw, ch),
            opacity,
            None,
        ));
    }
}
