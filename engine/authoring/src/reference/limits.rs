//! The table of `docs/engine/limits.md`: every limit a host can set, with its
//! key, default, largest value, hosts and description, from the list `capabilities`
//! answers, so the page and that list cannot differ.
//!
//! The rest of the page is written by hand: the limits that cannot be set have
//! no row to render.

use super::tables::{SpliceError, splice};
use crate::capabilities::capabilities;

/// The page's stem under `docs/engine/`.
pub const PAGE: &str = "limits";

/// The id of the table's markers.
const TABLE: &str = "limits#settable";

/// The page `text` with its table as the rows have it today.
///
/// # Errors
/// [`SpliceError`]: the page has not exactly one pair of the table's markers.
pub fn page(text: &str) -> Result<String, SpliceError> {
    splice(text, TABLE, &table())
}

fn table() -> String {
    let head = "| Key | Default | Largest value | Hosts | What it limits |\n\
                | --- | --- | --- | --- | --- |";
    let limits = capabilities().limits;
    limits.iter().fold(head.to_owned(), |table, row| {
        let (default, most) = (grouped(row.default), grouped(row.most));
        let hosts: Vec<String> = row.hosts.iter().map(|host| format!("`{host}`")).collect();
        format!(
            "{table}\n| `{}` | {default} | {most} | {} | {} |",
            row.key,
            hosts.join(", "),
            row.description
        )
    })
}

/// `number` with a comma between each three digits.
fn grouped(number: u64) -> String {
    let digits = number.to_string();
    let mut out = String::new();
    for (at, digit) in digits.chars().enumerate() {
        if at > 0 && (digits.len() - at).is_multiple_of(3) {
            out.push(',');
        }
        out.push(digit);
    }
    out
}

#[cfg(test)]
mod tests;
