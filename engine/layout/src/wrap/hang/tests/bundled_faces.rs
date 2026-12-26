//! The premise of [`hung_length`]: in every bundled face, the punctuation
//! measured as a run of its own is as long as its cell at the end of a line,
//! whatever comes before it.

use super::super::*;
use crate::font::test_support::repo_font_dir;
use crate::font::{FontFace, RunOptions, arrange_vertical, run_width, shape_run, vertical_extent};
use shojiku_core::TextOrientation::{Mixed, Upright};
use shojiku_core::TextSpacingTrim::{Normal, SpaceAll};
use std::path::PathBuf;

/// What can come before the punctuation: an ideograph, kana, Latin letters
/// with a ligature, a digit, brackets, the punctuation itself, and nothing.
const BEFORE: [&str; 9] = ["国", "アっ", "ffi", "7", "（", "）", "」。", "、", ""];

/// Every face file under `packs/fonts`.
fn faces() -> Vec<FontFace> {
    let packs = std::fs::read_dir(repo_font_dir()).expect("the font packs");
    packs
        .filter_map(|pack| std::fs::read_dir(pack.expect("a pack").path()).ok())
        .flatten()
        .map(|file| file.expect("a pack file").path())
        .filter(|path: &PathBuf| path.extension().is_some_and(|e| e == "ttf" || e == "otf"))
        .map(|path| FontFace::load(path.display().to_string(), &path).expect("a face loads"))
        .collect()
}

#[test]
fn the_punctuation_alone_is_as_long_as_its_cell_in_the_line() {
    let faces = faces();
    assert!(faces.len() >= 19, "bundled faces are missing");
    let punctuation: Vec<char> = (char::MIN..=char::MAX)
        .filter(|&c| is_comma_full_stop(c))
        .collect();
    assert_eq!(punctuation, ['、', '。', '，', '．', '｡', '､']);
    for face in &faces {
        for trim in [SpaceAll, Normal] {
            let opts = RunOptions {
                trim,
                ..RunOptions::spacing_only(0.0)
            };
            for (before, c) in BEFORE
                .iter()
                .flat_map(|b| punctuation.iter().map(move |c| (b, c)))
            {
                let line = format!("{before}{c}");
                let label = format!("{} {line} {trim:?}", face.id);
                let alone = hung_length(&line, None, &|r| run_width(&[face], r, 10.0, opts));
                let cell = shape_run(&[face], &line, 10.0, opts)
                    .last()
                    .map(|g| (g.source.start, g.advance));
                assert_eq!(cell, Some((before.len(), alone)), "{label}");
                for orient in [Mixed, Upright] {
                    let alone = hung_length(&line, None, &|r| {
                        vertical_extent(&[face], r, 10.0, orient, opts)
                    });
                    let cell = arrange_vertical(&[face], &line, 10.0, orient, opts, 0.0)
                        .last()
                        .map(|g| (g.source.start, g.advance));
                    assert_eq!(cell, Some((before.len(), alone)), "{label} {orient:?}");
                }
            }
        }
    }
}
