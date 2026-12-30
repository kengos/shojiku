//! What a preview does when the allocator refuses one of its buffers: an
//! error, whichever buffer it is. The allocator of this binary refuses the
//! n-th request of a page-sized buffer on the thread that asks it to; a
//! buffer whose refusal is not handled ends the process, and so the test.
//!
//! No page here has a raster image: the decoders allocate buffers of their
//! own that cannot be refused.

use shojiku_formatter::LangPack;
use shojiku_image::{Asset, AssetKind, AssetStore, ImageLimits, parse_svg};
use shojiku_layout::{
    ClipShape, FontStore, ImageShape, LayoutDocument, LayoutItem, LayoutPage, RectShape,
};
use shojiku_render_png::{PngOptions, RenderPngError, render_png_page, render_raw_page};
use std::alloc::{GlobalAlloc, Layout, System};
use std::cell::Cell;
use std::path::PathBuf;
use std::sync::OnceLock;

thread_local! {
    /// The size from which a request counts, `usize::MAX` outside [`refusing`].
    static LARGE: Cell<usize> = const { Cell::new(usize::MAX) };
    /// The large requests made so far.
    static MADE: Cell<usize> = const { Cell::new(0) };
    /// The large request to refuse, counted from 1; 0 refuses none.
    static REFUSED: Cell<usize> = const { Cell::new(0) };
}

struct Refusing;

// SAFETY: every request goes to the system allocator unchanged, or is refused
// with the null pointer the trait allows. The cells hold no heap memory.
unsafe impl GlobalAlloc for Refusing {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        if layout.size() >= LARGE.get() {
            MADE.set(MADE.get() + 1);
            if MADE.get() == REFUSED.get() {
                return std::ptr::null_mut();
            }
        }
        // SAFETY: the caller's contract is the one `System` asks for.
        unsafe { System.alloc(layout) }
    }

    unsafe fn dealloc(&self, ptr: *mut u8, layout: Layout) {
        // SAFETY: `ptr` came from `System.alloc` with this layout.
        unsafe { System.dealloc(ptr, layout) }
    }
}

#[global_allocator]
static ALLOCATOR: Refusing = Refusing;

/// Runs `render` with the `refused`-th request of `large` bytes or more
/// refused, and returns its result with the number of such requests.
fn refusing<T>(large: usize, refused: usize, render: impl FnOnce() -> T) -> (T, usize) {
    MADE.set(0);
    REFUSED.set(refused);
    LARGE.set(large);
    let result = render();
    LARGE.set(usize::MAX);
    (result, MADE.get())
}

fn fonts() -> &'static FontStore {
    static STORE: OnceLock<FontStore> = OnceLock::new();
    STORE.get_or_init(|| {
        let pack = LangPack::builtin("ja-JP", None)
            .expect("parse builtin ja-JP")
            .expect("builtin ja-JP exists");
        let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../packs/fonts");
        FontStore::load_from_pack(&pack, &[dir]).expect("fonts")
    })
}

/// One pixel per point.
fn options() -> PngOptions {
    PngOptions {
        scale: 1.0,
        ..PngOptions::default()
    }
}

fn page(side: f64, items: Vec<LayoutItem>) -> LayoutDocument {
    LayoutDocument {
        metadata: Default::default(),
        page_width: side,
        page_height: side,
        pages: vec![LayoutPage { items }],
    }
}

fn clip(at: f64, items: Vec<LayoutItem>) -> LayoutItem {
    LayoutItem::Clip(ClipShape {
        x: at,
        y: at,
        w: 600.0,
        h: 600.0,
        items,
        ..Default::default()
    })
}

/// A page of 1,000 x 1,000 px: an SVG in a clip in a clip.
fn clipped_svg(opacity: f32) -> (LayoutDocument, AssetStore) {
    let markup = r##"<svg viewBox="0 0 4 4"><rect width="4" height="4" fill="#ff0000"/></svg>"##;
    let tree = parse_svg(markup, &ImageLimits::default()).expect("svg");
    let mut assets = AssetStore::empty();
    assets.insert(Asset {
        id: "logo".to_string(),
        kind: AssetKind::Svg(tree.into()),
    });
    let image = LayoutItem::Image(ImageShape {
        asset_id: "logo".to_string(),
        opacity,
        link: None,
        x: 0.0,
        y: 0.0,
        w: 1_000.0,
        h: 1_000.0,
    });
    (
        page(1_000.0, vec![clip(0.0, vec![clip(300.0, vec![image])])]),
        assets,
    )
}

/// One byte a pixel of [`clipped_svg`]: the smallest buffer the
/// size of the page.
const PAGE: usize = 1_000_000;

#[test]
fn a_refused_canvas_mask_or_layer_is_an_error() {
    let (document, assets) = clipped_svg(0.5);
    let render = |refused| {
        refusing(PAGE, refused, || {
            render_raw_page(&document, fonts(), &assets, &options(), 0)
        })
    };
    fonts();
    // The canvas, a mask for each clip, and the layer.
    let (drawn, requests) = render(0);
    let page = drawn.expect("nothing is refused");
    assert_eq!(page.rgba[..4], [255, 255, 255, 255]);
    let inside = (450 * 1_000 + 450) * 4;
    assert_eq!(page.rgba[inside], 255);
    assert!((126..=129).contains(&page.rgba[inside + 1]));
    assert_eq!(requests, 4);
    for refused in 1..=requests {
        let (result, _) = render(refused);
        let err = result.expect_err("one buffer is refused");
        assert!(
            matches!(
                err,
                RenderPngError::CanvasAllocation {
                    width: 1_000,
                    height: 1_000
                }
            ),
            "request {refused}: {err}"
        );
    }
}

#[test]
fn an_opaque_svg_is_drawn_without_a_layer() {
    let (document, assets) = clipped_svg(1.0);
    fonts();
    let (drawn, requests) = refusing(PAGE, 0, || {
        render_raw_page(&document, fonts(), &assets, &options(), 0)
    });
    let inside = (450 * 1_000 + 450) * 4;
    let page = drawn.expect("nothing is refused");
    assert_eq!(page.rgba[inside..inside + 4], [255, 0, 0, 255]);
    assert_eq!(requests, 3, "the canvas and a mask for each clip");
}

#[test]
fn encoding_a_page_makes_no_other_buffer_of_its_size() {
    let (document, assets) = clipped_svg(0.5);
    let render = |refused| {
        refusing(PAGE, refused, || {
            render_png_page(&document, fonts(), &assets, &options(), 0)
        })
    };
    fonts();
    let (drawn, requests) = render(0);
    assert!(drawn.expect("nothing is refused").starts_with(b"\x89PNG"));
    assert_eq!(requests, 4);
    for refused in 1..=requests {
        let (result, _) = render(refused);
        let err = result.expect_err("one buffer is refused");
        assert!(
            matches!(err, RenderPngError::CanvasAllocation { .. }),
            "request {refused}: {err}"
        );
    }
}

#[test]
fn a_refused_buffer_of_the_png_file_is_an_error() {
    // Squares in different colors, so that the file is larger than the
    // buffers the encoder keeps; it is the last thing that grows.
    let squares = (0..100 * 100).map(|i| {
        let shade = |step: usize| (i * step % 251) as f32 / 251.0;
        LayoutItem::Rect(RectShape {
            x: (i % 100 * 4) as f64,
            y: (i / 100 * 4) as f64,
            w: 4.0,
            h: 4.0,
            fill: Some((shade(37), shade(101), shade(173))),
            opacity: 1.0,
            ..Default::default()
        })
    });
    let document = page(400.0, squares.collect());
    let assets = AssetStore::empty();
    let render = |refused| {
        refusing(1_000, refused, || {
            render_png_page(&document, fonts(), &assets, &options(), 0)
        })
    };
    fonts();
    let (drawn, requests) = render(0);
    assert!(drawn.expect("nothing is refused").len() > 1_000);
    let (result, _) = render(requests);
    assert_eq!(
        result.expect_err("the file is refused").to_string(),
        "failed to encode PNG: the encoded page could not be allocated"
    );
}
