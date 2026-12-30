//! Unit tests for the host-side image-source policy.

use super::*;

#[test]
fn open_mode_allows_inline_unless_denied() {
    let mut policy = AssetPolicy::default();
    assert!(policy.allows_inline_dynamic(Some("qr")));
    assert!(policy.allows_inline_dynamic(None));

    policy.dynamic_deny.push("stamp".to_string());
    assert!(!policy.allows_inline_dynamic(Some("stamp")));
    assert!(policy.is_denied(Some("stamp")));
    assert!(!policy.is_denied(Some("qr")));
    assert!(!policy.is_denied(None));
}

#[test]
fn bundled_only_requires_explicit_allow() {
    let mut policy = AssetPolicy {
        mode: AssetMode::BundledOnly,
        ..AssetPolicy::default()
    };
    assert!(!policy.allows_inline_dynamic(Some("qr")));
    assert!(!policy.allows_inline_dynamic(None));

    policy.dynamic_allow.push("qr".to_string());
    assert!(policy.allows_inline_dynamic(Some("qr")));
    assert!(!policy.allows_inline_dynamic(Some("other")));

    // Deny wins over allow.
    policy.dynamic_deny.push("qr".to_string());
    assert!(!policy.allows_inline_dynamic(Some("qr")));
}

#[test]
fn the_default_mode_is_open() {
    assert_eq!(AssetPolicy::default().mode, AssetMode::Open);
}
