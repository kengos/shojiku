//! The C ABI harness: one input per flag, and the property failures it
//! catches.

use super::outcome::Outcome;
use super::*;

/// The smallest template that parses and validates.
const TEMPLATE: &str = "sections:\\n  body:\\n    type: flow\\n    items: []\\n";

#[test]
fn every_kind_of_request_sets_its_flag() {
    let valid = format!("{{\"template\":\"{TEMPLATE}\"}}");
    assert!(request(valid.as_bytes()).valid);
    assert!(request(b"{\"template\":\"sections: {}\"}").refused);
    assert!(request(b"\xff").invalid_utf8);
    for refused in [
        "[]",
        "{\"template\":\"\",\"nope\":1}",
        "{\"template\":\"\",\"scale\":0}",
        "{\"template\":\"\",\"scale\":10.5}",
    ] {
        assert!(request(refused.as_bytes()).invalid_request, "{refused}");
    }
    assert!(request(b"{\"template\":\"\",\"scale\":0}").scale_refused);
    let ids = vec!["\"a\""; 257].join(",");
    let over = format!("{{\"template\":\"\",\"denyDynamicImage\":[{ids}]}}");
    let paths = request(over.as_bytes());
    assert!(paths.invalid_request && paths.too_many_ids && !paths.scale_refused);
    assert!(request(b"").invalid_request);
}

#[test]
fn an_envelope_refused_for_another_reason_sets_no_bound_flag() {
    let ids = vec!["\"a\""; 257].join(",");
    for refused in [
        "[]".to_owned(),
        "{\"template\":\"\",\"nope\":1,\"scale\":0}".to_owned(),
        format!("{{\"nope\":1,\"allowDynamicImage\":[{ids}]}}"),
        "{\"template\":\"\",\"scale\":\"x\"}".to_owned(),
        // A duplicate key, and an id of another type past the cap.
        "{\"template\":\"\",\"scale\":1,\"scale\":0}".to_owned(),
        format!("{{\"template\":\"\",\"denyDynamicImage\":[{ids},1]}}"),
        format!("{{\"template\":\"\",\"scale\":0,\"denyDynamicImage\":[{ids}]}}"),
    ] {
        assert_eq!(
            request(refused.as_bytes()),
            RequestPaths {
                invalid_request: true,
                ..RequestPaths::default()
            },
            "{refused}"
        );
    }
}

#[test]
#[should_panic(expected = "was accepted")]
fn an_accepted_scale_out_of_range_fails() {
    assert_accepted_bounds("{\"scale\":11}");
}

#[test]
#[should_panic(expected = "entries was accepted")]
fn an_accepted_id_list_over_the_cap_fails() {
    let ids = vec!["\"a\""; 257].join(",");
    assert_accepted_bounds(&format!("{{\"allowDynamicImage\":[{ids}]}}"));
}

#[test]
#[should_panic(expected = "another status")]
fn a_failure_with_another_status_fails() {
    let outcome = Outcome {
        status: SHOJIKU_OK,
        success: 0,
        diagnostics: String::new(),
        error: String::new(),
    };
    assert_failed(&outcome, SHOJIKU_ERR_INVALID_UTF8, "invalid_utf8");
}

/// `options`, the separator, and an envelope that validates.
fn with(options: &[u8]) -> Vec<u8> {
    let envelope = format!("{{\"template\":\"{TEMPLATE}\"}}");
    [options, b"\0", envelope.as_bytes()].concat()
}

#[test]
fn every_kind_of_options_sets_its_flag() {
    for (options, expected) in [
        (
            &b"{}"[..],
            RequestPaths {
                options_accepted: true,
                valid: true,
                ..RequestPaths::default()
            },
        ),
        (
            b"{\"limits\":{\"maxPages\":1}}",
            RequestPaths {
                options_accepted: true,
                valid: true,
                ..RequestPaths::default()
            },
        ),
        // A lowered limit on the request, and one on the document.
        (
            b"{\"limits\":{\"maxRequestBytes\":1}}",
            RequestPaths {
                options_accepted: true,
                over_request: true,
                ..RequestPaths::default()
            },
        ),
        (
            b"{\"limits\":{\"maxTemplateBytes\":1}}",
            RequestPaths {
                options_accepted: true,
                refused: true,
                ..RequestPaths::default()
            },
        ),
        // A raised limit is read, and the envelope is not run under it.
        (
            b"{\"limits\":{\"maxPages\":501}}",
            RequestPaths {
                options_accepted: true,
                invalid_request: true,
                ..RequestPaths::default()
            },
        ),
        (
            b"{\"limits\":{\"maxPages\":0}}",
            RequestPaths {
                limit_refused: true,
                ..RequestPaths::default()
            },
        ),
        (
            b"[]",
            RequestPaths {
                options_refused: true,
                ..RequestPaths::default()
            },
        ),
        (b"\xff", RequestPaths::default()),
        (&[b' '; 65_537], RequestPaths::default()),
    ] {
        let name = String::from_utf8_lossy(&options[..options.len().min(40)]);
        assert_eq!(request(&with(options)), expected, "{name}");
    }
}

#[test]
#[should_panic(expected = "the options set other limits than they name")]
fn options_that_set_another_value_fail() {
    options::assert_accepted(
        "{\"limits\":{\"maxPages\":2}}",
        &crate::limits::HostLimits::default(),
    );
}

#[test]
#[should_panic(expected = "`maxPages` was accepted outside its range")]
fn an_accepted_limit_out_of_range_fails() {
    options::assert_accepted(
        "{\"limits\":{\"maxPages\":0}}",
        &crate::limits::HostLimits::default(),
    );
}

/// A length of exactly the cap is within it, for the options and for the
/// envelope.
#[test]
fn a_length_of_exactly_its_cap_is_accepted() {
    let accepted = RequestPaths {
        options_accepted: true,
        valid: true,
        ..RequestPaths::default()
    };
    let mut options = b"{}".to_vec();
    options.resize(65_536, b' ');
    assert_eq!(request(&with(&options)), accepted);

    let envelope = with(b"").len() - 1;
    let options = format!("{{\"limits\":{{\"maxRequestBytes\":{envelope}}}}}");
    assert_eq!(request(&with(options.as_bytes())), accepted);
}
