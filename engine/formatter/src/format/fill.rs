//! Filling the placeholders of a pack's layout (`"{symbol}{amount}"`) in one
//! pass, so that a value which spells a placeholder is printed as written.

/// `layout` with every occurrence of a slot's placeholder replaced by the
/// slot's value. `slots` pairs a placeholder, braces included, with its
/// value. The layout is read once, from the start: a value put in is never
/// read for placeholders, and any other text, another `{…}` included, is
/// copied as it is.
pub(super) fn fill(layout: &str, slots: &[(&str, &str)]) -> String {
    let mut out = String::with_capacity(layout.len());
    let mut rest = layout;
    while let Some(c) = rest.chars().next() {
        let slot = slots.iter().find(|(name, _)| rest.starts_with(name));
        match slot {
            Some((name, value)) => {
                out.push_str(value);
                rest = &rest[name.len()..];
            }
            None => {
                out.push(c);
                rest = &rest[c.len_utf8()..];
            }
        }
    }
    out
}
