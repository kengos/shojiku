//! What `Loaded` loads, and what it answers from an earlier load.

use super::*;

fn failed(reason: &str) -> Result<AssetKind, Refusal> {
    Err(ImageError::Bad(reason.to_owned()).into())
}

fn reason(outcome: &Outcome) -> String {
    match &**outcome {
        Err(Refusal {
            error: ImageError::Bad(reason),
            ..
        }) => reason.clone(),
        other => panic!("not a failure of the test: {other:?}"),
    }
}

#[test]
fn equal_texts_load_once_and_a_failure_is_kept() {
    let (first, second) = ("data:x".to_owned(), "data:x".to_owned());
    let mut loaded = Loaded::default();
    let a = loaded.text(&first, |_| Rc::new(failed("first load")));
    let b = loaded.text(&second, |_| panic!("an equal text loaded again"));
    let again = loaded.text(&first, |_| panic!("the same text loaded again"));
    assert_eq!(reason(&a), "first load");
    assert!(Rc::ptr_eq(&a, &b) && Rc::ptr_eq(&a, &again));
}

#[test]
fn a_text_that_starts_another_text_is_another_source() {
    // Both begin at one address.
    let long = "logo.png.old".to_owned();
    let mut loaded = Loaded::default();
    let a = loaded.text(&long, |_| Rc::new(failed("long")));
    let b = loaded.text(&long[..8], |_| Rc::new(failed("short")));
    assert_eq!((reason(&a), reason(&b)), ("long".into(), "short".into()));
}

#[test]
fn a_file_loads_once_for_every_text_that_leads_to_it() {
    let mut loaded = Loaded::default();
    let a = loaded.text("logo.png", |l| {
        l.file(Path::new("logo.png"), || failed("read"))
    });
    let b = loaded.text("./logo.png", |l| {
        l.file(Path::new("logo.png"), || panic!("the file was read again"))
    });
    let c = loaded.text("other.png", |l| {
        l.file(Path::new("other.png"), || failed("other"))
    });
    assert!(Rc::ptr_eq(&a, &b));
    assert_eq!(reason(&c), "other");
}
