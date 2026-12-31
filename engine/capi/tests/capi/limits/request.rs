//! `maxRequestBytes`, the library's own limit: the length of a request is held
//! to it before a byte is read, and nothing in the request changes it.

use super::*;

/// A request of `len` bytes: a good one, with spaces after it.
fn request_of(len: usize) -> Vec<u8> {
    let mut request = Document::new().request();
    request.resize(len, b' ');
    request
}

/// The refusal of a request of `len` bytes over `max`.
fn assert_too_large(outcome: &Outcome, len: usize, max: u64, end: &str) {
    outcome.assert_refused(
        SHOJIKU_ERR_TOO_LARGE,
        "call",
        "too_large",
        &format!("`request` is {len} bytes, over the {max}-byte cap{end}"),
    );
}

#[test]
fn a_request_past_the_default_is_refused_by_each_operation() {
    let (at, over) = (request_of(4_194_304), request_of(4_194_305));
    for (name, entry, entry_with) in ENTRIES {
        let read = call_without(entry, &at);
        assert!(read.success, "{name}");
        for refused in [
            call_without(entry, &over),
            call_with(entry_with, None, &over),
            call_with(entry_with, Some(b"{}"), &over),
        ] {
            assert_too_large(&refused, 4_194_305, 4_194_304, " (`maxRequestBytes`)");
        }
    }
}

#[test]
fn a_raised_limit_reads_a_longer_request() {
    let key = "maxRequestBytes";
    let (at, over) = (request_of(4_194_305), request_of(4_194_306));
    for (_, _, entry) in ENTRIES {
        under(entry, key, 4_194_305, &at).assert_clean();
        let refused = under(entry, key, 4_194_305, &over);
        assert_too_large(&refused, 4_194_306, 4_194_305, " (`maxRequestBytes`)");
    }
}

#[test]
fn a_lowered_limit_refuses_a_shorter_request() {
    let key = "maxRequestBytes";
    let (at, over) = (request_of(1_024), request_of(1_025));
    for (_, _, entry) in ENTRIES {
        under(entry, key, 1_024, &at).assert_clean();
        let refused = under(entry, key, 1_024, &over);
        assert_too_large(&refused, 1_025, 1_024, " (`maxRequestBytes`)");
    }
}

/// What a request holds is not looked at when it is too long: not its UTF-8,
/// not its JSON.
#[test]
fn a_request_past_the_limit_is_refused_unread() {
    for (_, _, entry) in ENTRIES {
        let refused = under(entry, "maxRequestBytes", 2, b"\xff\xff\xff");
        assert_too_large(&refused, 3, 2, " (`maxRequestBytes`)");
    }
}

/// The length is a lie, which is safe because the bytes are never read. It is
/// longer than a 32-bit target can say.
#[cfg(target_pointer_width = "64")]
#[test]
fn the_largest_value_of_the_limit_names_no_setting() {
    let options = limit("maxRequestBytes", 4_294_967_295);
    let mut out: *mut ShojikuResult = std::ptr::null_mut();
    // SAFETY: live options and a local slot. The length of the request is over
    // its limit, so the pointer is not read.
    let status = unsafe {
        shojiku_validate_with(
            options.as_ptr(),
            options.len(),
            b"{}".as_ptr(),
            4_294_967_296,
            &mut out,
        )
    };
    let refused = Outcome::read(status, out);
    assert_too_large(&refused, 4_294_967_296, 4_294_967_295, "");
}

/// Whoever writes the request is who the limits guard against.
#[test]
fn a_request_cannot_carry_its_own_limits() {
    let expected = "`template`, `definitions`, `params`, `lang`, `fontDirs`, `localeDirs`, \
                    `assetsDir`, `assetMode`, `allowDynamicImage`, `denyDynamicImage`, `scale`, \
                    `pageIndex`";
    for (key, value) in [
        ("limits", json!({ "maxPages": 1_000 })),
        ("options", json!({ "limits": { "maxPages": 1_000 } })),
        ("maxPages", json!(1_000)),
        ("maxRequestBytes", json!(1_000)),
    ] {
        let mut request = json!({ "template": TEMPLATE, "params": "{}" });
        request[key] = value;
        let request = serde_json::to_string(&request).expect("JSON");
        // Where the key ends, which is where the reader stops.
        let column = request.find(key).expect("the key") + key.len() + 1;
        let message =
            format!("unknown field `{key}`, expected one of {expected} at line 1 column {column}");
        for (_, entry, entry_with) in ENTRIES {
            for outcome in [
                call_without(entry, request.as_bytes()),
                call_with(entry_with, Some(b"{\"limits\":{}}"), request.as_bytes()),
            ] {
                outcome.assert_refused(
                    SHOJIKU_ERR_INVALID_REQUEST,
                    "request",
                    "invalid_request",
                    &message,
                );
            }
        }
    }
}
