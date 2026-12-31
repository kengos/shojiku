//! `options` that are refused, before the request is looked at, and the ones
//! that set nothing.

use super::*;

/// Calls each operation with `options` and a request that is not one, which is
/// never reached.
fn assert_each_refuses(options: &[u8], status: i32, step: &str, kind: &str, message: &str) {
    for (_, _, entry) in ENTRIES {
        let outcome = call_with(entry, Some(options), b"\xff");
        outcome.assert_refused(status, step, kind, message);
    }
}

#[test]
fn options_that_set_nothing_change_nothing() {
    let request = receipt_request();
    for (_, entry, entry_with) in ENTRIES {
        let before = call_without(entry, &request);
        assert!(before.success);
        for options in [None, Some(&b"{}"[..]), Some(b" {\"limits\": {}}\n")] {
            assert_eq!(call_with(entry_with, options, &request), before);
        }
    }
}

#[test]
fn a_null_options_pointer_is_no_options_whatever_its_length() {
    let request = Document::new().request();
    for (_, _, entry) in ENTRIES {
        for len in [0, 7, usize::MAX] {
            let mut out: *mut ShojikuResult = std::ptr::null_mut();
            // SAFETY: a null pointer, which is not read, a live request and a
            // local slot.
            let status = unsafe {
                entry(
                    std::ptr::null(),
                    len,
                    request.as_ptr(),
                    request.len(),
                    &mut out,
                )
            };
            Outcome::read(status, out).assert_clean();
        }
    }
}

#[test]
fn a_wrong_limit_is_refused() {
    let whole = "the limit `maxPages` must be a whole number";
    let twice = "the limit `maxPages` is given twice";
    for (limits, message) in [
        (r#"{"maxPagez":10}"#, "unknown limit `maxPagez`"),
        (r#"{"max_pages":10}"#, "unknown limit `max_pages`"),
        (r#"{"":10}"#, "unknown limit ``"),
        // The MCP server's own.
        (r#"{"maxLineBytes":10}"#, "unknown limit `maxLineBytes`"),
        (
            r#"{"maxPages":0}"#,
            "the limit `maxPages` is 0; it must be from 1 to 4294967294",
        ),
        (
            r#"{"maxPages":4294967295}"#,
            "the limit `maxPages` is 4294967295; it must be from 1 to 4294967294",
        ),
        (
            r#"{"maxInputDepth":121}"#,
            "the limit `maxInputDepth` is 121; it must be from 1 to 120",
        ),
        (
            r#"{"maxSchemaDepth":65}"#,
            "the limit `maxSchemaDepth` is 65; it must be from 1 to 64",
        ),
        (
            r#"{"maxRequestBytes":0}"#,
            "the limit `maxRequestBytes` is 0; it must be from 1 to 4294967295",
        ),
        (
            r#"{"maxRequestBytes":4294967296}"#,
            "the limit `maxRequestBytes` is 4294967296; it must be from 1 to 4294967295",
        ),
        (r#"{"maxPages":"10"}"#, whole),
        (r#"{"maxPages":1.5}"#, whole),
        (r#"{"maxPages":10.0}"#, whole),
        (r#"{"maxPages":1e3}"#, whole),
        (r#"{"maxPages":-1}"#, whole),
        (r#"{"maxPages":null}"#, whole),
        (r#"{"maxPages":true}"#, whole),
        (r#"{"maxPages":[10]}"#, whole),
        (r#"{"maxPages":{"value":10}}"#, whole),
        // One past the largest number of 64 bits.
        (r#"{"maxPages":18446744073709551616}"#, whole),
        (r#"{"maxPages":1,"maxPages":2}"#, twice),
        (r#"{"maxPages":1,"max\u0050ages":1}"#, twice),
        // Every mistake, in the order given.
        (
            r#"{"b":1,"maxRequestBytes":0,"a":1,"maxPages":"x","maxRequestBytes":5}"#,
            "unknown limit `b`; \
             the limit `maxRequestBytes` is 0; it must be from 1 to 4294967295; \
             unknown limit `a`; the limit `maxPages` must be a whole number; \
             the limit `maxRequestBytes` is given twice",
        ),
    ] {
        let options = format!("{{\"limits\":{limits}}}");
        assert_each_refuses(
            options.as_bytes(),
            SHOJIKU_ERR_INVALID_REQUEST,
            "request",
            "invalid_limit",
            message,
        );
    }
}

/// The message is cut, so the last mistakes may not be in it. The status and
/// the kind are the same.
#[test]
fn a_long_list_of_mistakes_is_cut_at_400_characters() {
    let wrong: Vec<String> = (10..40).map(|n| format!("\"wrong_{n}\":1")).collect();
    let options = format!("{{\"limits\":{{{}}}}}", wrong.join(","));
    let first: Vec<String> = (10..25)
        .map(|n| format!("unknown limit `wrong_{n}`"))
        .collect();
    let cut = first.join("; ") + "; unknown li";
    assert_eq!(cut.len(), 400);
    assert_each_refuses(
        options.as_bytes(),
        SHOJIKU_ERR_INVALID_REQUEST,
        "request",
        "invalid_limit",
        &cut,
    );
}

/// A key is quoted without its control characters, and not whole when it is
/// long.
#[test]
fn a_key_is_quoted_short_and_clean() {
    let options = json!({ "limits": { format!("\u{1b}[2J{}", "k".repeat(300)): 1 } });
    assert_each_refuses(
        options.to_string().as_bytes(),
        SHOJIKU_ERR_INVALID_REQUEST,
        "request",
        "invalid_limit",
        &format!("unknown limit `[2J{}…`", "k".repeat(77)),
    );
}

#[test]
fn options_of_another_shape_are_refused() {
    for (options, message) in [
        ("", "EOF while parsing a value at line 1 column 0"),
        (" ", "EOF while parsing a value at line 1 column 1"),
        ("{", "EOF while parsing an object at line 1 column 1"),
        (
            "null",
            "invalid type: null, expected an object at line 1 column 4",
        ),
        (
            "[]",
            "invalid type: sequence, expected an object at line 1 column 0",
        ),
        (
            r#"[{"maxPages":1}]"#,
            "invalid type: sequence, expected an object at line 1 column 0",
        ),
        (
            r#""limits""#,
            "invalid type: string \"limits\", expected an object at line 1 column 8",
        ),
        (
            r#"{"limit":{"maxPages":1}}"#,
            "unknown field `limit`, expected `limits` at line 1 column 8",
        ),
        (
            r#"{"maxPages":1}"#,
            "unknown field `maxPages`, expected `limits` at line 1 column 11",
        ),
        (
            r#"{"limits":{},"template":"x"}"#,
            "unknown field `template`, expected `limits` at line 1 column 23",
        ),
        (
            r#"{"limits":{"maxPages":1},"limits":{}}"#,
            "duplicate field `limits` at line 1 column 33",
        ),
        (
            r#"{"limits":null}"#,
            "invalid type: null, expected an object of limits at line 1 column 14",
        ),
        (
            r#"{"limits":[["maxPages",1]]}"#,
            "invalid type: sequence, expected an object of limits at line 1 column 10",
        ),
        (
            r#"{"limits":1000}"#,
            "invalid type: integer `1000`, expected an object of limits at line 1 column 14",
        ),
        // A number the JSON reader itself refuses, before it is a limit.
        (
            r#"{"limits":{"maxPages":1e999}}"#,
            "number out of range at line 1 column 27",
        ),
        (
            r#"{"limits":{}} x"#,
            "trailing characters at line 1 column 15",
        ),
    ] {
        assert_each_refuses(
            options.as_bytes(),
            SHOJIKU_ERR_INVALID_REQUEST,
            "request",
            "invalid_request",
            &format!("`options`: {message}"),
        );
    }
}

#[test]
fn options_that_are_not_utf8_are_refused() {
    assert_each_refuses(
        b"{\"limits\":{\"\xff\":1}}",
        SHOJIKU_ERR_INVALID_UTF8,
        "call",
        "invalid_utf8",
        "`options` is not valid UTF-8",
    );
}

/// 64 KiB of options are read, and one byte more is not looked at. No setting
/// raises it, so none is named.
#[test]
fn options_have_a_size_of_their_own() {
    let mut options = limit("maxRequestBytes", 1).into_bytes();
    options.resize(65_536, b' ');
    assert_each_refuses(
        &[&options[..], b" "].concat(),
        SHOJIKU_ERR_TOO_LARGE,
        "call",
        "too_large",
        "`options` is 65537 bytes, over the 65536-byte cap",
    );
    for (_, _, entry) in ENTRIES {
        call_with(entry, Some(&options), b"{}").assert_refused(
            SHOJIKU_ERR_TOO_LARGE,
            "call",
            "too_large",
            "`request` is 2 bytes, over the 1-byte cap (`maxRequestBytes`)",
        );
    }
}

/// Good options do not make a null request, or a null slot for the result,
/// anything else than it is.
#[test]
fn the_other_pointers_are_still_required() {
    let options = limit("maxPages", 1);
    let request = Document::new().request();
    for (_, _, entry) in ENTRIES {
        let mut out: *mut ShojikuResult = std::ptr::null_mut();
        // SAFETY: live options, a null request, which is refused unread, and a
        // local slot.
        let status = unsafe {
            entry(
                options.as_ptr(),
                options.len(),
                std::ptr::null(),
                9,
                &mut out,
            )
        };
        Outcome::read(status, out).assert_refused(
            SHOJIKU_ERR_NULL_ARG,
            "call",
            "null_argument",
            "`request` must not be null",
        );
        // SAFETY: live buffers and a null slot, which is refused before any
        // work.
        let status = unsafe {
            entry(
                options.as_ptr(),
                options.len(),
                request.as_ptr(),
                request.len(),
                std::ptr::null_mut(),
            )
        };
        assert_eq!(status, SHOJIKU_ERR_NULL_ARG);
    }
}
