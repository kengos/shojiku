//! How a warning quotes the SVG: at most 80 characters of a value or a name.

use super::*;

#[test]
fn a_warning_quotes_at_most_80_characters() {
    let shown = "q".repeat(80);
    let long = format!("{shown}rest");
    for (content, expected) in [
        (
            format!("<g stroke-width='{long}'/>"),
            format!("invalid stroke-width `{shown}…` ignored"),
        ),
        (
            format!("<g fill='{long}'/>"),
            format!("unsupported paint `{shown}…` ignored"),
        ),
        (
            format!("<g stroke='{long}'/>"),
            format!("unsupported paint `{shown}…` ignored"),
        ),
        (
            format!("<g transform='{long}'/>"),
            format!("invalid transform `{shown}…` truncated"),
        ),
        (
            format!("<circle r='{long}'/>"),
            format!("invalid `r` value `{shown}…` treated as 0"),
        ),
        (
            format!("<{long}/>"),
            format!("unsupported element <{shown}…> skipped"),
        ),
        (
            format!("<rect width='1' height='1' fill='url(#{long})'/>"),
            format!("unknown gradient `#{shown}…` ignored"),
        ),
        (
            format!("<linearGradient id='g' x1='{long}'/>"),
            format!("invalid gradient `x1` `{shown}…` ignored"),
        ),
        (
            format!("<linearGradient id='g' gradientUnits='{long}'/>"),
            format!("unsupported gradientUnits `{shown}…` -> objectBoundingBox"),
        ),
        (
            format!("<linearGradient id='g' spreadMethod='{long}'/>"),
            format!("unsupported spreadMethod `{shown}…` -> pad"),
        ),
    ] {
        let tree = parse(&format!("<svg viewBox='0 0 8 8'>{content}</svg>"));
        assert_eq!(tree.warnings, [expected]);
    }
}

#[test]
fn values_that_begin_with_the_same_80_characters_are_one_warning() {
    let shown = "q".repeat(80);
    let tree = parse(&format!(
        "<svg viewBox='0 0 8 8'><g fill='{shown}a'/><g fill='{shown}b'/></svg>"
    ));
    assert_eq!(
        tree.warnings,
        [format!("unsupported paint `{shown}…` ignored")]
    );
}
