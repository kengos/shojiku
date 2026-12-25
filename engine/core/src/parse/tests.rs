//! Unit tests for the template parse: the cost of its walks over a long key
//! above a long sequence, and a template at the container bound.

use super::*;

/// Parses `yaml` as a template on another thread and gives up after a
/// deadline, so a walk that went quadratic again fails instead of hanging.
fn template_within_deadline(yaml: String) -> Result<crate::template::Template, CoreError> {
    let (send, recv) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        // The receiver is gone only after the deadline already failed.
        send.send(crate::template::parse_template(&yaml)).ok();
    });
    recv.recv_timeout(std::time::Duration::from_secs(60))
        .expect("the pass-1 walks finish in time")
}

#[test]
fn a_long_key_over_a_long_sequence_costs_the_walks_their_sum_not_product() {
    // Spelling the path at every node copied the 4 MiB key into each of the
    // million elements' paths: ~4 TB of copying, inside the input cap, which
    // no machine finishes within the deadline.
    let key = "k".repeat(4 << 20);
    let zeros = vec!["0"; 1_000_000].join(",");
    let body = "sections:\n  body:\n    type: flow\n    items: [ { type: text, text: x } ]\n";
    // The key walk runs over all of it before the refusal after it, whose
    // path is spelled as before.
    let refused = format!("? {key}\n: [{zeros}]\nstyles:\n  5: {{}}\n{body}");
    let err = template_within_deadline(refused).expect_err("refused");
    let CoreError::Located { path, .. } = &err else { panic!("{err:?}") };
    assert_eq!(path, "styles");
    // String keys only: the nesting walk crosses the sequence; the
    // re-locating pass does not, the unknown root key being no buffered node.
    let unknown = format!("{body}? {key}\n: [{zeros}]\n");
    let err = template_within_deadline(unknown).expect_err("unknown key");
    assert!(matches!(err, CoreError::Located { .. }), "{err:?}");
}

#[test]
fn a_legal_template_at_the_container_bound_is_read() {
    // The deepest nesting a valid template reaches through containers alone:
    // two levels per container, under the root, `sections`, `body` and the
    // body's `items`.
    let mut item = "{ type: text, text: x }".to_owned();
    for _ in 0..crate::template::MAX_CONTAINER_DEPTH {
        item = format!("{{ type: container, items: [ {item} ] }}");
    }
    let doc = format!("sections:\n  body:\n    type: flow\n    items: [ {item} ]\n");
    assert!(crate::yaml::parse(&doc).is_ok());
    assert!(crate::template::parse_template(&doc).is_ok());
}
