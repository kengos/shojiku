//! What the server says of its limits: in `--help`, in `capabilities` and in
//! the descriptors of the tools.

use super::*;

const HEADING: &str =
    "Limits (a whole number, 1 or more; an error calls `--max-pages` `maxPages`):\n";

#[test]
fn the_help_lists_every_limit_with_its_default_and_its_largest_value() {
    let out = server(&["--help"], &[]);
    assert_eq!(out.status.code(), Some(0));
    let text = String::from_utf8(out.stdout).expect("utf-8");
    let (_, limits) = text.split_once(HEADING).expect("the heading");
    let words: Vec<&str> = limits.split_whitespace().collect();
    let flags: Vec<&str> = words
        .windows(2)
        .filter(|pair| pair[1] == "<N>")
        .map(|pair| pair[0])
        .collect();
    assert_eq!(flags, LIMITS.map(|(flag, _, _, _)| flag));
    let limits = words.join(" ");
    for (_, key, default, most) in LIMITS {
        let numbers = format!(" Default {default}, at most {most}");
        assert!(limits.contains(&numbers), "{key}\n---\n{limits}");
    }
    for entry in [
        "--max-inline-bytes <N> The most bytes one source passed inline in a tool call may have. \
         The request that carries it is held to `maxLineBytes`, so raise both. Default 524288, at most 4294967295 --max-line-bytes",
        "--max-line-bytes <N> The most bytes one request may have, as the line of JSON that \
         carries it. Default 1048576, at most 4294967295",
    ] {
        assert!(limits.contains(entry), "{entry}\n---\n{limits}");
    }
}

#[test]
fn the_short_help_leaves_the_limits_to_the_long_one() {
    let out = server(&["-h"], &[]);
    assert_eq!(out.status.code(), Some(0));
    let text = String::from_utf8(out.stdout).expect("utf-8");
    assert!(text.contains("--font-dir"), "{text}");
    assert!(text.contains("see more with '--help'"), "{text}");
    assert!(!text.contains("--max-"), "{text}");
}

/// The keys and the numbers of the limits that name this server.
fn listed(capabilities: &Value) -> Vec<(&str, u64, u64)> {
    let limits = capabilities["limits"].as_array().expect("limits");
    limits
        .iter()
        .filter(|limit| {
            let hosts = limit["hosts"].as_array().expect("hosts");
            hosts.iter().any(|host| host == "mcp")
        })
        .map(|limit| {
            let number = |name: &str| limit[name].as_u64().expect("a number");
            (
                limit["key"].as_str().expect("key"),
                number("default"),
                number("most"),
            )
        })
        .collect()
}

fn defaults() -> serde_json::Map<String, Value> {
    LIMITS
        .iter()
        .map(|(_, key, default, _)| ((*key).to_owned(), json!(default)))
        .collect()
}

#[test]
fn capabilities_lists_what_the_server_takes_and_the_values_in_effect() {
    let plain = last_part(&answer(&[], "capabilities", &json!({})));
    let keys = plain["capabilities"].as_array().expect("keys");
    assert!(keys.iter().any(|key| key == "mcp.limits"));
    assert_eq!(
        listed(&plain),
        LIMITS.map(|(_, key, default, most)| (key, default, most))
    );
    assert_eq!(plain["effective"], json!(defaults()));

    let flags = ["--max-pages=1000", "--max-line-bytes=2000000"];
    let set = last_part(&answer(&flags, "capabilities", &json!({})));
    let mut expected = defaults();
    expected.insert("maxPages".into(), json!(1_000));
    expected.insert("maxLineBytes".into(), json!(2_000_000));
    assert_eq!(set["effective"], json!(expected));
    // What the build accepts has not changed.
    assert_eq!(set["limits"], plain["limits"]);
}

#[test]
fn the_descriptors_have_the_inline_and_the_line_limit_in_effect() {
    let list = json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/list" }).to_string();
    for (flags, expected) in [
        (
            &[][..],
            "at most 524288 bytes, and the whole request at most 1048576 bytes.",
        ),
        (
            &["--max-inline-bytes=777", "--max-line-bytes=888"],
            "at most 777 bytes, and the whole request at most 888 bytes.",
        ),
    ] {
        let answers = answers(flags, std::slice::from_ref(&list));
        let tools = answers[0]["result"]["tools"].as_array().expect("tools");
        let mut found = false;
        for tool in tools {
            for source in ["definitions", "template", "params"] {
                let property = &tool["inputSchema"]["properties"][source];
                if let Some(text) = property["description"].as_str() {
                    assert!(text.ends_with(expected), "{text}");
                    found = true;
                }
            }
        }
        assert!(found);
    }
}
