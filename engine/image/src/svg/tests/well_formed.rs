//! Markup that is not well-formed XML: `parse_svg` returns
//! `ImageError::Svg` for it instead of a tree.

use super::*;

#[test]
fn markup_that_is_not_well_formed_xml_is_refused() {
    let cases = [
        (
            "xmlns written twice on one element",
            r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 2" xmlns="http://www.w3.org/2000/svg"/>"#,
        ),
        (
            "a processing instruction named XML",
            r#"<?XML a?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 2"/>"#,
        ),
        (
            "a character reference to a surrogate",
            r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 2" id="&#xD800;"/>"#,
        ),
        (
            "a character reference above U+10FFFF",
            r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 2" id="&#x110000;"/>"#,
        ),
    ];
    let accepted: Vec<&str> = cases
        .iter()
        .filter(|(_, svg)| {
            !matches!(
                parse_svg(svg, &ImageLimits::default()),
                Err(ImageError::Svg(_))
            )
        })
        .map(|(name, _)| *name)
        .collect();
    assert_eq!(accepted, Vec::<&str>::new(), "accepted markup");
}
