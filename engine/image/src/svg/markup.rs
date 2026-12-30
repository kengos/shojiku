//! The limits on the markup handed to the XML reader, checked on the text
//! before it is parsed. A host cannot set them.

use crate::error::ImageError;

#[cfg(test)]
mod tests;

/// The most namespace declarations in one SVG.
const MAX_NAMESPACES: usize = 1024;

/// The most attributes on one element; its namespace declarations have the
/// limit above.
const MAX_ATTRIBUTES: usize = 256;

/// The longest namespace name, in bytes as written.
const MAX_NAMESPACE_NAME: usize = 256;

/// The prefix, or the whole name, of an attribute that declares a namespace.
const XMLNS: &str = "xmlns";

/// The white space of XML, which is less than [`char::is_whitespace`].
const SPACE: [char; 4] = [' ', '\t', '\r', '\n'];

/// Refuses markup over the limits. Every `xmlns` in the text counts as a
/// declaration, wherever it stands. Markup that is not well-formed may pass:
/// the XML reader refuses it.
pub(super) fn check(text: &str) -> Result<(), ImageError> {
    if text.matches(XMLNS).nth(MAX_NAMESPACES).is_some() {
        return Err(ImageError::Svg(format!(
            "more than {MAX_NAMESPACES} namespace declarations"
        )));
    }
    // An attribute value holds no `<`, so a tag ends before the next one.
    text.split('<').skip(1).try_for_each(check_tag)
}

/// Checks the attributes of one tag, given from after its `<` to the next
/// `<` of the text.
fn check_tag(tag: &str) -> Result<(), ImageError> {
    // The start of a comment, CDATA or a processing instruction. A tag
    // written inside one is checked like any other.
    if tag.starts_with(['!', '?']) {
        return Ok(());
    }
    let mut others = 0;
    for (name, value) in attributes(tag) {
        if declares_namespace(name) {
            if value.len() > MAX_NAMESPACE_NAME {
                return Err(ImageError::Svg(format!(
                    "a namespace name is over {MAX_NAMESPACE_NAME} bytes"
                )));
            }
        } else {
            others += 1;
            if others > MAX_ATTRIBUTES {
                return Err(ImageError::Svg(format!(
                    "more than {MAX_ATTRIBUTES} attributes on one element"
                )));
            }
        }
    }
    Ok(())
}

/// Whether the XML reader takes an attribute of this name as a namespace
/// declaration.
fn declares_namespace(name: &str) -> bool {
    match name.split_once(':') {
        Some((prefix, local)) => prefix == XMLNS || local == XMLNS,
        None => name == XMLNS,
    }
}

/// The name and the value of each attribute of a tag, as written, up to the
/// end of the tag or to anything that is no attribute.
fn attributes(tag: &str) -> impl Iterator<Item = (&str, &str)> {
    let mut rest = tag;
    std::iter::from_fn(move || {
        let (before, after) = rest.split_at(rest.find(['=', '>'])?);
        let value = after.strip_prefix('=')?.trim_start_matches(SPACE);
        let quote = value.chars().next().filter(|c| matches!(c, '"' | '\''))?;
        let (value, after) = value[1..].split_once(quote)?;
        let name = before.trim_end_matches(SPACE).rsplit(SPACE).next()?;
        rest = after;
        Some((name, value))
    })
}
