//! What counts towards the limits on the markup handed to the XML reader,
//! and what does not.

use super::*;

const LONG: usize = 257;

fn refusal(text: &str) -> String {
    parse_svg(text, &ImageLimits::default())
        .expect_err("refused")
        .to_string()
}

fn pairs(count: usize) -> String {
    (0..count).map(|i| format!("a{i}=\"\" ")).collect()
}

#[test]
fn attributes_are_counted_for_each_element() {
    let g = format!("<g {}/>", pairs(256));
    let tree = parse(&format!("<svg viewBox='0 0 8 8'>{g}{g}</svg>"));
    assert!(tree.warnings.is_empty(), "{:?}", tree.warnings);
}

#[test]
fn an_element_inside_the_root_is_held_to_the_attribute_limit() {
    for quote in ['"', '\''] {
        let attributes = pairs(LONG).replace('"', &quote.to_string());
        assert_eq!(
            refusal(&format!("<svg viewBox='0 0 8 8'><g {attributes}/></svg>")),
            "invalid svg: more than 256 attributes on one element"
        );
    }
}

#[test]
fn an_attribute_is_counted_whatever_its_value_and_spacing() {
    // A `>` and an `=` inside a value neither end the tag nor count.
    let attributes: String = (0..256).map(|i| format!("a{i} =\n'>=\"' ")).collect();
    parse(&format!("<svg viewBox='0 0 8 8'><g {attributes}/></svg>"));
    assert_eq!(
        refusal(&format!(
            "<svg viewBox='0 0 8 8'><g {attributes}b=''/></svg>"
        )),
        "invalid svg: more than 256 attributes on one element"
    );
}

#[test]
fn attribute_like_text_outside_a_tag_is_not_counted() {
    let pairs = pairs(LONG);
    for content in [
        pairs.clone(),
        format!("<!-- {pairs} -->"),
        format!("<![CDATA[ {pairs} ]]>"),
        format!("<?p {pairs} ?>"),
    ] {
        parse(&format!("<svg viewBox='0 0 8 8'><g>{content}</g></svg>"));
    }
}

#[test]
fn a_tag_written_in_a_comment_or_cdata_is_checked_like_any_other() {
    let g = format!("<g {}/>", pairs(LONG));
    for content in [format!("<!-- {g} -->"), format!("<![CDATA[ {g} ]]>")] {
        assert_eq!(
            refusal(&format!("<svg viewBox='0 0 8 8'>{content}</svg>")),
            "invalid svg: more than 256 attributes on one element"
        );
    }
}

#[test]
fn a_declaration_is_recognized_as_the_xml_reader_does() {
    let long = "u".repeat(LONG);
    for name in ["p:xmlns", "xmlns:a\u{1680}b"] {
        assert_eq!(
            refusal(&format!("<svg viewBox='0 0 8 8' {name}='{long}'/>")),
            "invalid svg: a namespace name is over 256 bytes",
            "{name}"
        );
    }
    // A name that only begins with `xmlns` is an ordinary attribute.
    parse(&format!("<svg viewBox='0 0 8 8' xmlnsx='{long}'/>"));
    assert_eq!(
        refusal(&format!(
            "<svg viewBox='0 0 8 8'><g xmlnsx='' {}/></svg>",
            pairs(256)
        )),
        "invalid svg: more than 256 attributes on one element"
    );
}

#[test]
fn only_the_value_of_a_declaration_is_a_namespace_name() {
    let long = "u".repeat(LONG);
    parse(&format!(
        "<svg viewBox='0 0 8 8' xmlns:n='u' id='{long}' xmlns='v' n:xmlns-like='{long}'/>"
    ));
    for declaration in ["xmlns", "xmlns:n", "xmlns "] {
        assert_eq!(
            refusal(&format!("<svg viewBox='0 0 8 8' {declaration}='{long}'/>")),
            "invalid svg: a namespace name is over 256 bytes"
        );
    }
}

#[test]
fn declarations_are_counted_over_the_whole_text() {
    let own = "<g xmlns='u'/>".repeat(1024);
    parse(&format!("<svg viewBox='0 0 8 8'>{own}</svg>"));
    assert_eq!(
        refusal(&format!("<svg viewBox='0 0 8 8' xmlns='u'>{own}</svg>")),
        "invalid svg: more than 1024 namespace declarations"
    );
}

#[test]
fn a_malformed_tag_is_left_to_the_xml_reader() {
    for text in [
        "<svg viewBox=8/>",
        "<svg viewBox='0 0 8 8/>",
        "<svg viewBox=",
    ] {
        let message = refusal(text);
        assert!(message.starts_with("invalid svg: xml: "), "{message}");
    }
}
