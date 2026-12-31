//! The header and the exports must say the same thing.
//!
//! `include/shojiku.h` is hand-written, which buys prose a generator cannot
//! produce and costs exactly one risk: the two drifting apart. This is the
//! gate on that risk, and it runs both ways — an export the header never
//! declares is unusable, and a declaration with no export behind it is a
//! linker error in someone else's build. The two are compared as whole
//! declarations, with the types and the names of the arguments in their order:
//! two arguments of one type that trade places still compile in C.

use super::*;

/// Every function this crate exports, as its C declaration, taken from the
/// `#[unsafe(no_mangle)]` items themselves rather than from a list someone has
/// to remember to update.
fn exported_functions() -> Vec<String> {
    let mut found = Vec::new();
    for file in rust_sources(&PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src")) {
        let text = std::fs::read_to_string(&file).expect("a source file");
        // What follows the attribute, when it is an attribute and not a
        // mention in a comment.
        for item in text.split("\n#[unsafe(no_mangle)]\n").skip(1) {
            let (_, signature) = item
                .split_once("extern \"C\" fn ")
                .expect("a #[unsafe(no_mangle)] item declares an extern fn");
            let (signature, _) = signature.split_once('{').expect("a function body");
            found.push(as_c(signature));
        }
    }
    found.sort();
    found
}

/// A Rust signature, from its name on, as the C declaration of the function.
fn as_c(signature: &str) -> String {
    let (name, rest) = signature.split_once('(').expect("the argument list");
    let (args, returned) = rest.split_once(')').expect("the end of the list");
    let args: Vec<String> = args
        .split(',')
        .map(str::trim)
        .filter(|arg| !arg.is_empty())
        .map(|arg| {
            let (name, of) = arg.split_once(':').expect("an argument with a type");
            c_type(of.trim(), name)
        })
        .collect();
    let args = match args.is_empty() {
        true => "void".to_owned(),
        false => args.join(", "),
    };
    let returned = returned.trim().trim_start_matches("->").trim();
    c_type(returned, &format!("{name}({args})"))
}

/// A Rust type of this ABI in C, before what has that type.
fn c_type(of: &str, what: &str) -> String {
    let of = match of {
        "" => "void ",
        "i32" => "int32_t ",
        "u32" => "uint32_t ",
        "usize" => "size_t ",
        "*const u8" => "const uint8_t *",
        "*const ShojikuResult" => "const ShojikuResult *",
        "*mut ShojikuResult" => "ShojikuResult *",
        "*mut i32" => "int32_t *",
        "*mut usize" => "size_t *",
        "*mut *const u8" => "const uint8_t **",
        "*mut *mut ShojikuResult" => "ShojikuResult **",
        other => panic!("no C type is known for `{other}`: add it here"),
    };
    format!("{of}{what}")
}

/// The header's text.
fn header_text() -> String {
    std::fs::read_to_string(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("include/shojiku.h"))
        .expect("the header")
}

/// Every function the header declares, each on one line with single spaces. A
/// declaration starts at column zero; comments and preprocessor lines do not.
fn declared_functions() -> Vec<String> {
    let header = header_text();
    let mut found = Vec::new();
    let mut lines = header.lines();
    while let Some(line) = lines.next() {
        let starts = line.starts_with(|c: char| c.is_ascii_alphabetic());
        if !(starts && line.contains("shojiku_") && line.contains('(')) {
            continue;
        }
        let mut declaration = line.to_owned();
        while !declaration.ends_with(';') {
            declaration += " ";
            declaration += lines.next().expect("the end of a declaration").trim();
        }
        found.push(declaration.trim_end_matches(';').to_owned());
    }
    found.sort();
    found
}

/// Every `.rs` file under a directory, recursively.
fn rust_sources(dir: &PathBuf) -> Vec<PathBuf> {
    let mut files = Vec::new();
    for entry in std::fs::read_dir(dir).expect("a source directory") {
        let path = entry.expect("a directory entry").path();
        if path.is_dir() {
            files.extend(rust_sources(&path));
        } else if path.extension().is_some_and(|ext| ext == "rs") {
            files.push(path);
        }
    }
    files
}

#[test]
fn the_header_declares_exactly_what_the_library_exports() {
    let exported = exported_functions();
    let declared = declared_functions();

    // Print the input counts before asserting anything about them: a scan
    // that silently matched nothing would otherwise pass this test twice
    // over, once in each direction.
    println!(
        "header parity: {} exported functions, {} header declarations",
        exported.len(),
        declared.len()
    );
    assert!(
        exported.len() >= 20,
        "the scan found only {} exports, which cannot be right",
        exported.len()
    );
    assert!(
        exported
            .iter()
            .all(|function| function.contains("shojiku_")),
        "every export is namespaced: {exported:?}"
    );
    assert_eq!(
        exported, declared,
        "the header and the exports have drifted apart"
    );
}

#[test]
fn every_status_code_in_the_header_has_the_value_the_library_returns() {
    // The symbols matching is not enough: an SDK branches on these NUMBERS,
    // and a header that renumbers one silently turns "not UTF-8" into
    // "malformed request" in seven languages at once. Nothing else pins them.
    let expected = [
        ("SHOJIKU_OK", SHOJIKU_OK),
        ("SHOJIKU_ERR_NULL_ARG", SHOJIKU_ERR_NULL_ARG),
        ("SHOJIKU_ERR_INVALID_UTF8", SHOJIKU_ERR_INVALID_UTF8),
        ("SHOJIKU_ERR_INVALID_REQUEST", SHOJIKU_ERR_INVALID_REQUEST),
        ("SHOJIKU_ERR_TOO_LARGE", SHOJIKU_ERR_TOO_LARGE),
        ("SHOJIKU_ERR_OUT_OF_RANGE", SHOJIKU_ERR_OUT_OF_RANGE),
        ("SHOJIKU_ERR_PANIC", SHOJIKU_ERR_PANIC),
    ];
    let header = header_text();
    let defines: Vec<(String, i32)> = header
        .lines()
        .filter_map(|line| line.strip_prefix("#define SHOJIKU"))
        .filter_map(|rest| {
            let mut parts = rest.split_whitespace();
            let name = format!("SHOJIKU{}", parts.next()?);
            Some((name, parts.next()?.parse().ok()?))
        })
        .collect();

    // Print the input count before asserting on it: a parser that matched
    // nothing would otherwise satisfy every "contains" check below.
    println!("header defines found: {}", defines.len());
    assert_eq!(
        defines.len(),
        expected.len(),
        "the header defines {} status codes, the library has {}",
        defines.len(),
        expected.len()
    );
    for (name, value) in expected {
        assert!(
            defines.contains(&(name.to_string(), value)),
            "the header must define {name} as {value}, got {defines:?}"
        );
    }
}
