//! What the check reads of a tag, compared with what the XML reader reports
//! of it: the same declarations and the same other attributes. A new version
//! of the reader that reads a tag in another way fails here.

use super::*;

/// The namespace names a tag declares, and its other attributes.
type Read = (Vec<String>, Vec<(String, String)>);

fn read_by_the_check(element: &str) -> Read {
    let tag = element.split('<').nth(1).expect("a tag");
    let (declared, others): (Vec<_>, Vec<_>) = attributes(tag)
        .map(|(name, value)| (name.to_owned(), value.to_owned()))
        .partition(|(name, _)| declares_namespace(name));
    (declared.into_iter().map(|(_, uri)| uri).collect(), others)
}

fn read_by_the_xml_reader(element: &str) -> Read {
    let doc = roxmltree::Document::parse(element).expect(element);
    let root = doc.root_element();
    let declared = root
        .namespaces()
        // The reader binds this prefix itself.
        .filter(|namespace| namespace.name() != Some("xml"))
        .map(|namespace| namespace.uri().to_owned());
    let others = root
        .attributes()
        .map(|a| (element[a.range_qname()].to_owned(), a.value().to_owned()));
    (declared.collect(), others.collect())
}

#[test]
fn a_tag_is_read_as_the_xml_reader_reads_it() {
    for (element, declared, others) in [
        // Where a tag ends.
        ("<g/>", 0, 0),
        ("<g></g>", 0, 0),
        ("<g a='1'/>", 0, 1),
        ("<g a='1' />", 0, 1),
        ("<g a='1'>b='2'</g>", 0, 1),
        ("<g>b='2'</g>", 0, 0),
        ("<g a='>' b='/>' c='/'/>", 0, 3),
        // Quotes, and what a value holds.
        ("<g a='\"' b=\"'\" c='' d=\"\"/>", 0, 4),
        ("<g a='x=1 y=2' b=\"xmlns='u'\"/>", 0, 2),
        // White space.
        ("<g\ta\n=\r\n'1'\r\n\tb \t= \"2\"\r/>", 0, 2),
        // Names that declare a namespace.
        ("<g xmlns='u'/>", 1, 0),
        ("<g xmlns=''/>", 1, 0),
        ("<g xmlns='u' xmlns:n='v' a='1' n:a='2'/>", 2, 2),
        ("<g xmlns:xmlns='u'/>", 1, 0),
        ("<g n:xmlns='u'/>", 1, 0),
        ("<g :xmlns='u'/>", 1, 0),
        // Names that do not.
        ("<g :a='1'/>", 0, 1),
        ("<g xml:space='preserve'/>", 0, 1),
        ("<g xmlnsx='1' xmlns-n='2' xmlns.n='3' XMLNS='4'/>", 0, 4),
        (
            "<g xmlns:n='u' n:xmlnsx='1' xmlnsx:a='2' xmlns:xmlnsx='v'/>",
            2,
            2,
        ),
        ("<xmlnsx a='1'/>", 0, 1),
        ("<n:g xmlns:n='u'/>", 1, 0),
        // Names that are not ASCII.
        ("<g 名='1' xmlns:名='u' 名:a='2' a\u{b7}='3'/>", 1, 3),
        ("<g xmlns:a\u{1680}b='u' a\u{1680}b:c='1'/>", 1, 1),
        ("<g a\u{1680}xmlns='1' xmlns\u{1680}='2'/>", 0, 2),
    ] {
        let read = read_by_the_check(element);
        assert_eq!(read, read_by_the_xml_reader(element), "{element}");
        assert_eq!(
            (read.0.len(), read.1.len()),
            (declared, others),
            "{element}"
        );
    }
}

#[test]
fn a_value_as_written_is_never_shorter_than_the_xml_reader_reads_it() {
    for value in [
        "&#9;",
        "&#128;",
        "&#x800;",
        "&#65536;",
        "&amp;&lt;",
        "a\r\nb\tc",
    ] {
        let element = format!("<g xmlns='{value}'/>");
        let (written, read) = (
            read_by_the_check(&element).0,
            read_by_the_xml_reader(&element).0,
        );
        assert_eq!((written.len(), read.len()), (1, 1), "{value:?}");
        assert!(written[0].len() >= read[0].len(), "{value:?}");
    }
}

#[test]
fn markup_that_is_not_well_formed_is_refused_by_the_xml_reader() {
    for element in [
        // No name, a name of three parts, an empty local name.
        "<g =''/>",
        "<g a:b:c=''/>",
        "<g xmlns:=''/>",
        // A name of two words, attributes with nothing between them.
        "<g a b=''/>",
        "<g a=''b=''/>",
        // White space that is not XML's.
        "<g\u{a0}a=''/>",
        "<g a\u{3000}=''/>",
        "<g a=\u{2003}''/>",
        // A value without quotes, with a `<` or with no end.
        "<g a=1/>",
        "<g a='<'/>",
        "<g a='/>",
        // Attributes past a `/` and in an end tag, and a document type.
        "<g a=''/ b=''/>",
        "<g></g a=''>",
        "<!DOCTYPE g><g/>",
    ] {
        assert!(roxmltree::Document::parse(element).is_err(), "{element}");
    }
}
