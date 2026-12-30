//! The read of a document's file: each document held to its own size limit,
//! the same refusal as that of the parse, a pipe and an endless device read
//! only as far as the limit, and what a server refuses to open.

use super::*;
use crate::Limits;
use crate::sources::load_template;
use std::path::PathBuf;

fn dir(name: &str) -> PathBuf {
    let dir = std::env::temp_dir()
        .join(format!("shojiku-source-{}", std::process::id()))
        .join(name);
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).expect("temp dir");
    dir
}

fn limit(key: &str, value: u64) -> InputLimits {
    Limits::from_pairs([(key, value)]).expect("limits").input
}

/// The text of the refusal of a file over the limit, with the size it gives.
fn over(result: Result<String, SourceError>) -> (String, Option<usize>) {
    match result {
        Err(SourceError::Core(err)) => {
            let text = err.to_string();
            let CoreError::OverLimit {
                limit: shojiku_core::Limit::InputBytes,
                given,
                path: None,
                line: 0,
                column: 0,
                ..
            } = err
            else {
                panic!("{err:?}")
            };
            (text, given)
        }
        other => panic!("{other:?}"),
    }
}

fn io_error(result: Result<String, SourceError>) -> (io::ErrorKind, String) {
    match result {
        Err(SourceError::Io(err)) => (err.kind(), err.to_string()),
        other => panic!("{other:?}"),
    }
}

#[test]
fn each_document_is_read_up_to_its_own_limit() {
    let file = dir("limits").join("document");
    for (input, what, key) in [
        (Input::Template, "template", "maxTemplateBytes"),
        (Input::Definitions, "definitions", "maxDefinitionsBytes"),
        (Input::Params, "params", "maxParamsBytes"),
    ] {
        let ten = limit(key, 10);
        for pipes in [Pipes::Read, Pipes::Refuse] {
            std::fs::write(&file, "0123456789").expect("write");
            let read = read_source(&file, input, &ten, pipes);
            assert_eq!(read.expect("at the limit"), "0123456789");
            std::fs::write(&file, "0123456789a").expect("write");
            assert_eq!(
                over(read_source(&file, input, &ten, pipes)),
                (
                    format!(
                        "{what} is over a limit: the input is 11 bytes, over the 10-byte input cap (`{key}`)"
                    ),
                    Some(11)
                )
            );
            // The two other documents are not held to it.
            for other in [Input::Template, Input::Definitions, Input::Params] {
                let read = read_source(&file, other, &ten, pipes);
                assert_eq!(read.is_ok(), other != input, "{key} {other:?}");
            }
        }
    }
}

#[test]
fn the_default_limit_is_16_mib() {
    let path = dir("default").join("template.yml");
    // Sparse: refused by its recorded size.
    let file = File::create(&path).expect("create");
    file.set_len(16_777_217).expect("set_len");
    let read = || {
        read_source(
            &path,
            Input::Template,
            &InputLimits::default(),
            Pipes::Refuse,
        )
    };
    assert_eq!(
        over(read()).0,
        "template is over a limit: the input is 16777217 bytes, over the 16777216-byte input cap (`maxTemplateBytes`)"
    );
    file.set_len(16_777_216).expect("set_len");
    assert_eq!(read().expect("at the limit").len(), 16_777_216);
}

#[test]
fn the_refusal_is_the_one_the_parse_gives() {
    let path = dir("same").join("template.yml");
    let ten = limit("maxTemplateBytes", 10);
    std::fs::write(&path, "0123456789a").expect("write");
    let read = read_source(&path, Input::Template, &ten, Pipes::Read);
    let Err(SourceError::Core(read)) = read else { panic!("{read:?}") };
    let parsed = load_template("0123456789a", &ten).expect_err("over");
    assert_eq!(format!("{read:?}"), format!("{parsed:?}"));
}

#[test]
fn a_file_over_the_limit_is_refused_for_its_size_whatever_it_holds() {
    let path = dir("latin1").join("params.json");
    let ten = limit("maxParamsBytes", 10);
    std::fs::write(&path, b"\xe9 23456789a").expect("write");
    assert_eq!(
        over(read_source(&path, Input::Params, &ten, Pipes::Read)).1,
        Some(11)
    );
    std::fs::write(&path, b"id: \xe9").expect("write");
    assert_eq!(
        io_error(read_source(&path, Input::Params, &ten, Pipes::Read)),
        (
            io::ErrorKind::InvalidData,
            "incomplete utf-8 byte sequence from index 4".to_string()
        )
    );
}

#[test]
fn a_missing_file_is_not_found() {
    let path = dir("missing").join("absent.yml");
    for pipes in [Pipes::Read, Pipes::Refuse] {
        let read = read_source(&path, Input::Template, &InputLimits::default(), pipes);
        assert_eq!(io_error(read).0, io::ErrorKind::NotFound);
    }
}

#[cfg(unix)]
#[test]
fn a_directory_is_an_i_o_error_and_not_a_file_over_the_limit() {
    let path = dir("directory");
    let one = limit("maxParamsBytes", 1);
    let read = read_source(&path, Input::Params, &one, Pipes::Read);
    assert_eq!(io_error(read).0, io::ErrorKind::IsADirectory);
}

/// A FIFO that a thread writes `content` to once.
#[cfg(unix)]
fn fifo(name: &str, content: &'static str) -> PathBuf {
    let path = dir(name).join("fifo");
    let made = std::process::Command::new("mkfifo")
        .arg(&path)
        .status()
        .expect("mkfifo runs");
    assert!(made.success());
    let to = path.clone();
    // Its error is the reader's going away before the end.
    std::thread::spawn(move || std::fs::write(to, content));
    path
}

#[cfg(unix)]
#[test]
fn a_pipe_is_read_up_to_the_limit_and_gives_no_size_over_it() {
    let ten = limit("maxParamsBytes", 10);
    let at = fifo("fifo-at", "0123456789");
    let read = read_source(&at, Input::Params, &ten, Pipes::Read);
    assert_eq!(read.expect("at the limit"), "0123456789");
    let past = fifo("fifo-past", "0123456789a");
    assert_eq!(
        over(read_source(&past, Input::Params, &ten, Pipes::Read)),
        (
            "params is over a limit: the input is over the 10-byte input cap (`maxParamsBytes`)"
                .to_string(),
            None
        )
    );
}

#[cfg(unix)]
#[test]
fn what_never_ends_is_refused_past_the_limit() {
    let zero = Path::new("/dev/zero");
    let read = read_source(zero, Input::Params, &InputLimits::default(), Pipes::Read);
    assert_eq!(
        over(read),
        (
            "params is over a limit: the input is over the 16777216-byte input cap (`maxParamsBytes`)".to_string(),
            None
        )
    );
}

#[cfg(unix)]
#[test]
fn a_server_opens_nothing_but_a_regular_file() {
    let dir = dir("special");
    // Nothing writes to it, so opening it would block.
    let fifo = dir.join("params.json");
    let made = std::process::Command::new("mkfifo")
        .arg(&fifo)
        .status()
        .expect("mkfifo runs");
    assert!(made.success());
    let zero = dir.join("template.yml");
    std::os::unix::fs::symlink("/dev/zero", &zero).expect("symlink");
    for path in [zero, dir, fifo] {
        // On a thread, so that a read which opened the FIFO fails here.
        let (answer, answered) = std::sync::mpsc::channel();
        let from = path.clone();
        std::thread::spawn(move || {
            let limits = InputLimits::default();
            answer.send(read_source(&from, Input::Params, &limits, Pipes::Refuse))
        });
        let read = answered.recv_timeout(std::time::Duration::from_secs(30));
        let read = read.expect("answered without waiting for a writer");
        assert_eq!(
            io_error(read),
            (
                io::ErrorKind::InvalidInput,
                "not a regular file; refused unread".to_string()
            ),
            "{}",
            path.display()
        );
    }
}
