//! Framing bounds, response builders, and the echo clip.

use super::*;
use std::io::Cursor;

/// The default of the server.
const MAX_LINE: u64 = 1_048_576;

#[test]
fn reads_lines_stripping_newlines_then_eof() {
    let mut input = Cursor::new(b"one\ntwo\r\n".to_vec());
    assert!(matches!(read_frame(&mut input, MAX_LINE).unwrap(), Frame::Line(l) if l == "one"));
    assert!(matches!(read_frame(&mut input, MAX_LINE).unwrap(), Frame::Line(l) if l == "two"));
    assert!(matches!(
        read_frame(&mut input, MAX_LINE).unwrap(),
        Frame::Eof
    ));
}

#[test]
fn final_line_without_newline_is_still_a_line() {
    let mut input = Cursor::new(b"tail".to_vec());
    assert!(matches!(read_frame(&mut input, MAX_LINE).unwrap(), Frame::Line(l) if l == "tail"));
}

#[test]
fn exactly_max_line_is_accepted() {
    let mut data = vec![b'x'; 1_048_576];
    data.push(b'\n');
    let mut input = Cursor::new(data);
    assert!(
        matches!(read_frame(&mut input, MAX_LINE).unwrap(), Frame::Line(l) if l.len() == 1_048_576)
    );
}

#[test]
fn oversized_line_is_drained_and_the_next_line_survives() {
    // More than twice the cap, so what is dropped is itself over it.
    let mut data = vec![b'x'; 2_097_252];
    data.push(b'\n');
    data.extend_from_slice(b"next\n");
    let mut input = Cursor::new(data);
    assert!(matches!(
        read_frame(&mut input, MAX_LINE).unwrap(),
        Frame::Oversized
    ));
    assert!(matches!(read_frame(&mut input, MAX_LINE).unwrap(), Frame::Line(l) if l == "next"));
}

#[test]
fn oversized_line_at_eof_drains_cleanly() {
    let mut input = Cursor::new(vec![b'x'; 1_048_581]);
    assert!(matches!(
        read_frame(&mut input, MAX_LINE).unwrap(),
        Frame::Oversized
    ));
    assert!(matches!(
        read_frame(&mut input, MAX_LINE).unwrap(),
        Frame::Eof
    ));
}

#[test]
fn a_smaller_cap_bounds_the_line_the_same_way() {
    // `abcd` is one byte over a cap of 3, so it is dropped
    // and the next line is read whole; `abc` fits the cap exactly.
    let mut input = Cursor::new(b"abcd\nabc\n".to_vec());
    assert!(matches!(
        read_frame(&mut input, 3).unwrap(),
        Frame::Oversized
    ));
    assert!(matches!(read_frame(&mut input, 3).unwrap(), Frame::Line(l) if l == "abc"));
    assert!(matches!(read_frame(&mut input, 3).unwrap(), Frame::Eof));
}

#[test]
fn a_final_line_without_a_newline_may_be_as_long_as_the_cap() {
    let mut input = Cursor::new(b"abc".to_vec());
    assert!(matches!(read_frame(&mut input, 3).unwrap(), Frame::Line(l) if l == "abc"));
    let mut input = Cursor::new(b"abcd".to_vec());
    assert!(matches!(
        read_frame(&mut input, 3).unwrap(),
        Frame::Oversized
    ));
}

#[test]
fn builders_shape_responses() {
    let ok = result_response(json!(1), json!({ "a": 1 }));
    assert_eq!(ok["jsonrpc"], "2.0");
    assert_eq!(ok["id"], 1);
    assert_eq!(ok["result"]["a"], 1);
    let err = error_response(Value::Null, PARSE_ERROR, "bad");
    assert!(err["id"].is_null());
    assert_eq!(err["error"]["code"], -32700);
    assert_eq!(err["error"]["message"], "bad");
}

#[test]
fn write_frame_emits_one_line_and_propagates_failures() {
    let mut out = Vec::new();
    write_frame(&mut out, &json!({ "x": "a\nb" })).expect("write");
    let text = String::from_utf8(out).expect("utf8");
    // The embedded newline is escaped; exactly one physical line.
    assert_eq!(text, "{\"x\":\"a\\nb\"}\n");

    struct FailingWriter;
    impl Write for FailingWriter {
        fn write(&mut self, _buf: &[u8]) -> std::io::Result<usize> {
            Err(std::io::Error::other("pipe closed"))
        }
        fn flush(&mut self) -> std::io::Result<()> {
            Ok(())
        }
    }
    assert!(write_frame(&mut FailingWriter, &json!({})).is_err());
}

#[test]
fn clip_strips_controls_and_bounds_length() {
    assert_eq!(clip("a\x1b[31mb\n"), "a[31mb");
    assert_eq!(clip(&"x".repeat(500)).len(), 200);
}
