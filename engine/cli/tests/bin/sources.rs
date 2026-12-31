//! How the files of a document are read: one over its size limit is refused
//! with the answer its parse gives, a pipe is read like a file, and one that
//! never ends is refused too.

use super::*;
use serde_json::{Value, json};
use std::process::Stdio;

const TEMPLATE: &str = "sections:\n  body: { type: flow, items: [{ type: text, text: hi }] }\n";

/// A template of one byte over the default limit. Sparse: it takes no disk.
fn oversize(name: &str) -> PathBuf {
    let path = temp_path(name);
    let file = std::fs::File::create(&path).expect("create");
    file.set_len(16_777_217).expect("set_len");
    path
}

/// The JSON `validate` prints for `what` over its size limit.
fn too_large(what: &str, detail: &str, setting: &str) -> Value {
    json!({ "items": [{
        "code": "parse_error",
        "category": "parse",
        "severity": "error",
        "message": format!("failed to parse {what} at ``: {detail}"),
        "args": { "what": what, "path": "", "detail": detail, "max": 16_777_216.0, "setting": setting },
    }] })
}

/// The diagnostics on stdout, without the engine's source line of each.
fn printed(out: &Output) -> Value {
    let mut diags: Value = serde_json::from_slice(&out.stdout).expect("diagnostics JSON");
    for item in diags["items"].as_array_mut().expect("items") {
        item.as_object_mut().expect("item").remove("origin");
    }
    diags
}

#[test]
fn validate_prints_a_file_over_the_limit_as_a_diagnostic() {
    let good = temp_path("sources-good.yml");
    std::fs::write(&good, TEMPLATE).expect("write");
    let big = oversize("sources-validate");
    let detail = "the input is 16777217 bytes, over the 16777216-byte input cap";
    let (good_arg, big_arg) = (path_arg(good.clone()), path_arg(big.clone()));
    for (what, setting, args) in [
        (
            "template",
            "maxTemplateBytes",
            vec!["--templates", &big_arg],
        ),
        (
            "definitions",
            "maxDefinitionsBytes",
            vec!["--templates", &good_arg, "--definitions", &big_arg],
        ),
        (
            "params",
            "maxParamsBytes",
            vec!["--templates", &good_arg, "--params", &big_arg],
        ),
    ] {
        let out = shojiku(&[&["validate"], args.as_slice()].concat());
        assert_eq!(out.status.code(), Some(1), "{what}");
        assert_eq!(printed(&out), too_large(what, detail, setting));
    }
    std::fs::remove_file(big).expect("cleanup");
    std::fs::remove_file(good).expect("cleanup");
}

#[test]
fn the_other_commands_fail_with_the_document_its_size_and_the_limit() {
    let good = temp_path("sources-others.yml");
    std::fs::write(&good, TEMPLATE).expect("write");
    let params = temp_path("sources-params.json");
    std::fs::write(&params, "{}").expect("write");
    let big = oversize("sources-others");
    let (good_arg, params_arg) = (path_arg(good.clone()), path_arg(params.clone()));
    let big_arg = path_arg(big.clone());
    let inspect = ["inspect", "--templates"];
    for (what, setting, args) in [
        (
            "template",
            "maxTemplateBytes",
            vec!["formats", "--templates", &big_arg],
        ),
        (
            "template",
            "maxTemplateBytes",
            [&inspect[..], &[&big_arg, "--params", &params_arg]].concat(),
        ),
        (
            "params",
            "maxParamsBytes",
            [&inspect[..], &[&good_arg, "--params", &big_arg]].concat(),
        ),
        (
            "definitions",
            "maxDefinitionsBytes",
            [
                &inspect[..],
                &[&good_arg, "--params", &params_arg],
                &["--definitions", &big_arg],
            ]
            .concat(),
        ),
    ] {
        let out = shojiku(&args);
        assert_eq!(out.status.code(), Some(1), "{args:?}");
        assert_eq!(
            String::from_utf8_lossy(&out.stderr),
            format!(
                "shojiku: {what} is over a limit: \
                 the input is 16777217 bytes, over the 16777216-byte input cap (`{setting}`)\n"
            )
        );
    }
    for path in [big, good, params] {
        std::fs::remove_file(path).expect("cleanup");
    }
}

#[test]
fn a_file_that_is_not_utf_8_is_an_error_with_its_path() {
    let path = temp_path("sources-latin1.yml");
    std::fs::write(&path, b"id: \xe9 \n").expect("write");
    let out = shojiku(&["validate", "--templates", &path_arg(path.clone())]);
    std::fs::remove_file(&path).expect("cleanup");
    assert_eq!(out.status.code(), Some(1));
    let stderr = String::from_utf8_lossy(&out.stderr);
    assert!(stderr.contains(&path_arg(path)), "{stderr}");
    assert!(
        stderr.contains("invalid utf-8 sequence of 1 bytes from index 4"),
        "{stderr}"
    );
}

/// `validate` with `params` from its standard input.
#[cfg(unix)]
fn validate_stdin(template: &str, stdin: Stdio, write: Option<&[u8]>) -> Output {
    use std::io::Write;
    let mut child = Command::new(env!("CARGO_BIN_EXE_shojiku"))
        .args(["validate", "--templates", template])
        .args(["--params", "/dev/stdin"])
        .stdin(stdin)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("spawn shojiku");
    if let (Some(mut pipe), Some(bytes)) = (child.stdin.take(), write) {
        pipe.write_all(bytes).expect("write to the pipe");
    }
    child.wait_with_output().expect("wait")
}

#[cfg(unix)]
#[test]
fn params_are_read_from_a_pipe_to_its_end() {
    let template = temp_path("sources-pipe.yml");
    std::fs::write(&template, TEMPLATE).expect("write");
    let arg = path_arg(template.clone());
    let good = validate_stdin(&arg, Stdio::piped(), Some(b"{ \"a\": 1 }"));
    assert_eq!(good.status.code(), Some(0));
    assert_eq!(printed(&good), json!({ "items": [] }));

    // The end of the pipe is read: what is broken is the last byte.
    let broken = validate_stdin(&arg, Stdio::piped(), Some(b"{ \"a\": 1 ]"));
    assert_eq!(broken.status.code(), Some(1));
    let printed = printed(&broken);
    assert_eq!(printed["items"][0]["code"], "parse_error", "{printed}");
    assert_eq!(printed["items"][0]["args"]["what"], "params", "{printed}");
    std::fs::remove_file(template).expect("cleanup");
}

#[cfg(unix)]
#[test]
fn a_stream_that_never_ends_is_refused_past_the_limit() {
    let template = temp_path("sources-endless.yml");
    std::fs::write(&template, TEMPLATE).expect("write");
    let zero = std::fs::File::open("/dev/zero").expect("open");
    let out = validate_stdin(&path_arg(template.clone()), zero.into(), None);
    std::fs::remove_file(template).expect("cleanup");
    assert_eq!(out.status.code(), Some(1));
    let detail = "the input is over the 16777216-byte input cap";
    assert_eq!(printed(&out), too_large("params", detail, "maxParamsBytes"));
}
