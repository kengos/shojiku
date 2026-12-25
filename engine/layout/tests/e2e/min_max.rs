//! `minWidth`/`maxWidth`/`minHeight`/`maxHeight` end to end —
//! deliberately cross-cutting (containers, text, flex rows, and grid
//! cells all clamp through the shared `clamp_size`); split by axis, plus
//! `negative` for a negative bound, which CSS ignores.

mod auto_column;
mod content_sized;
mod height;
mod negative;
mod width;
