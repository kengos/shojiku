//! What a limit changes in the answers to tool calls: each tool runs under
//! the flags the server was started with, and nothing in a call changes them.

use super::*;

const TEMPLATE: &str = "sections:\n  body: { type: flow, items: [{ type: text, text: hi }] }\n";

/// A document of two pages.
const TWO_PAGES: &str = "sections:\n  body:\n    type: flow\n    items:\n      \
    - { type: text, text: one }\n      - { type: page_break }\n      - { type: text, text: two }\n";

/// `text` with a comment after it, `len` bytes in all.
fn padded(text: &str, len: usize) -> String {
    let rest = len - text.len() - 2;
    format!("{text}#{}\n", "x".repeat(rest))
}

/// The one diagnostic of `diagnostics`: its code and the args of a limit.
fn only(diagnostics: &Value) -> (&str, Option<f64>, Option<&str>) {
    let items = diagnostics["items"].as_array().expect("items");
    assert_eq!(items.len(), 1, "{diagnostics}");
    let args = &items[0]["args"];
    (
        items[0]["code"].as_str().expect("code"),
        args["max"].as_f64(),
        args["setting"].as_str(),
    )
}

#[test]
fn the_pages_of_a_document_are_held_to_the_flag() {
    let document = json!({ "template": TWO_PAGES, "params": "{}" });
    for tool in ["render_preview", "inspect_layout"] {
        let refused = answer(&["--max-pages=1"], tool, &document);
        assert_eq!(refused["result"]["isError"], true, "{tool}");
        let diagnostics = last_part(&refused);
        assert_eq!(
            only(&diagnostics),
            ("page_overflow", Some(1.0), Some("maxPages")),
            "{tool}"
        );
        let drawn = answer(&["--max-pages=2"], tool, &document);
        assert_eq!(drawn["result"]["isError"], false, "{tool}");
        assert_eq!(last_part(&drawn), json!({ "items": [] }), "{tool}");
    }
}

/// Every tool that reads a source reads it under the flags: at the limit, and
/// one byte over it.
#[test]
fn the_sources_of_each_tool_are_held_to_the_flag() {
    let flags = ["--max-template-bytes=100"];
    for (tool, is_error) in [
        ("validate", false),
        ("render_preview", true),
        ("inspect_layout", true),
        ("format_catalog", false),
    ] {
        let document = |len| json!({ "template": padded(TEMPLATE, len), "params": "{}" });
        let read = answer(&flags, tool, &document(100));
        assert_eq!(read["result"]["isError"], false, "{tool}");
        assert_eq!(last_part(&read), json!({ "items": [] }), "{tool}");

        let refused = answer(&flags, tool, &document(101));
        assert_eq!(refused["result"]["isError"], is_error, "{tool}");
        let diagnostics = last_part(&refused);
        assert_eq!(
            only(&diagnostics),
            ("parse_error", Some(100.0), Some("maxTemplateBytes")),
            "{tool}"
        );
    }
}

#[test]
fn a_preview_page_is_held_to_the_flag() {
    let document = json!({
        "template": "page: { size: { w: 100, h: 50 }, margin: 0 }\n\
                     sections:\n  body: { type: flow, items: [{ type: text, text: hi }] }\n",
        "params": "{}",
        "scale": 1,
    });
    let drawn = answer(&["--max-preview-pixels=5000"], "render_preview", &document);
    assert_eq!(drawn["result"]["isError"], false);
    let refused = answer(&["--max-preview-pixels=4999"], "render_preview", &document);
    assert_eq!(
        refused["result"],
        json!({
            "isError": true,
            "content": [{
                "type": "text",
                "text": "canvas 100x50px exceeds the 4999 pixel cap (`maxPreviewPixels`)",
            }],
        })
    );
}

#[test]
fn an_inline_source_is_held_to_the_flag() {
    let sources = |len| json!({ "template": padded(TEMPLATE, len) });
    let at = answer(&["--max-inline-bytes=100"], "validate", &sources(100));
    assert_eq!(last_part(&at), json!({ "items": [] }));
    for (flags, len, message) in [
        (
            &["--max-inline-bytes=100"][..],
            101,
            "`template` is 101 bytes, over the 100-byte inline cap; \
             pass `templatePath` instead (`maxInlineBytes`)",
        ),
        (
            &[],
            524_289,
            "`template` is 524289 bytes, over the 524288-byte inline cap; \
             pass `templatePath` instead (`maxInlineBytes`)",
        ),
    ] {
        assert_eq!(
            answer(flags, "validate", &sources(len)),
            json!({ "jsonrpc": "2.0", "id": 1, "error": { "code": -32602, "message": message } })
        );
    }
}

/// Every source of every tool: the one that is too long is refused before any
/// of them is parsed.
#[test]
fn each_inline_source_of_each_tool_is_held_to_the_flag() {
    let all = &["template", "definitions", "params"][..];
    for (tool, sources) in [
        ("validate", all),
        ("render_preview", all),
        ("inspect_layout", all),
        ("format_catalog", &["template"]),
    ] {
        for source in sources {
            let mut document = json!({ "template": TEMPLATE, "params": "{}" });
            document[source] = json!(" ".repeat(101));
            let message = format!(
                "`{source}` is 101 bytes, over the 100-byte inline cap; \
                 pass `{source}Path` instead (`maxInlineBytes`)"
            );
            assert_eq!(
                answer(&["--max-inline-bytes=100"], tool, &document),
                json!({
                    "jsonrpc": "2.0", "id": 1,
                    "error": { "code": -32602, "message": message },
                }),
                "{tool} {source}"
            );
        }
    }
}

#[test]
fn a_line_is_held_to_the_flag_and_the_next_one_is_answered() {
    let ping = |spaces: usize| format!("{{\"id\":1,\"method\":\"ping\"}}{}", " ".repeat(spaces));
    let at = ping(76);
    assert_eq!(at.len(), 100);
    let pong = json!({ "jsonrpc": "2.0", "id": 1, "result": {} });
    for (flags, at, over, cap) in [
        (&["--max-line-bytes=100"][..], ping(76), ping(77), 100),
        (&[], ping(1_048_552), ping(1_048_553), 1_048_576),
    ] {
        let refused = json!({
            "jsonrpc": "2.0", "id": null,
            "error": {
                "code": -32700,
                "message": format!("request line exceeds the {cap}-byte cap (`maxLineBytes`)"),
            },
        });
        assert_eq!(
            answers(flags, &[at.clone(), over, at]),
            [pong.clone(), refused, pong.clone()]
        );
    }
}

/// A larger inline source needs a longer line too.
#[test]
fn a_raised_inline_limit_and_line_limit_let_a_larger_source_in() {
    let document = json!({ "template": padded(TEMPLATE, 1_048_576) });
    let flags = ["--max-inline-bytes=2097152", "--max-line-bytes=8388608"];
    let read = answer(&flags, "validate", &document);
    assert_eq!(last_part(&read), json!({ "items": [] }));

    let line = answer(&flags[..1], "validate", &document);
    assert_eq!(
        line["error"]["message"],
        "request line exceeds the 1048576-byte cap (`maxLineBytes`)"
    );
    let inline = answer(&flags[1..], "validate", &document);
    assert_eq!(
        inline["error"]["message"],
        "`template` is 1048576 bytes, over the 524288-byte inline cap; \
         pass `templatePath` instead (`maxInlineBytes`)"
    );
}

/// The client is the one the limits guard against.
#[test]
fn nothing_in_a_call_changes_a_limit() {
    let document = |more: Value| {
        let mut document = json!({ "template": TWO_PAGES, "params": "{}" });
        let members = document.as_object_mut().expect("an object");
        members.extend(more.as_object().expect("an object").clone());
        document
    };
    for more in [
        json!({ "maxPages": 2 }),
        json!({ "limits": { "maxPages": 2 } }),
        json!({ "limit": "maxPages=2" }),
        json!({ "effective": { "maxPages": 2 } }),
    ] {
        let refused = answer(&["--max-pages=1"], "inspect_layout", &document(more));
        assert_eq!(only(&last_part(&refused)).0, "page_overflow");
    }
    let list = json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/list" }).to_string();
    let text = answers(&[], &[list])[0]["result"]["tools"].to_string();
    for (_, key, _, _) in LIMITS {
        assert!(!text.contains(&format!("\"{key}\"")), "{key}");
    }
}
