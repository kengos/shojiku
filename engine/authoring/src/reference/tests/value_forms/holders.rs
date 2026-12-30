//! The smallest document of each object form that has a key taking a number
//! or a length: where the engine reads a value written at that key.

/// Which file the document is, and so which door reads it.
#[derive(Clone, Copy)]
pub(super) enum Root {
    Template,
    Definitions,
}

/// One form's smallest document, as JSON, and the JSON pointer of the form's
/// object in it.
pub(super) struct Holder {
    pub form: &'static str,
    pub root: Root,
    pub document: &'static str,
    pub at: &'static str,
}

const fn template(form: &'static str, document: &'static str, at: &'static str) -> Holder {
    Holder {
        form,
        root: Root::Template,
        document,
        at,
    }
}

/// The first item of an absolute body.
const ITEM: &str = "/sections/body/items/0";

pub(super) const HOLDERS: &[Holder] = &[
    template(
        "AnchorOffset",
        r#"{"sections":{"body":{"type":"absolute","items":[
            {"type":"line","from":{"item":"a","offset":{}},"to":{"x":0,"y":0}},
            {"type":"rect","id":"a","box":{"x":0,"y":0,"w":10,"h":10}}]}}}"#,
        "/sections/body/items/0/from/offset",
    ),
    template(
        "Band",
        r#"{"sections":{"header":{},"body":{"type":"absolute"}}}"#,
        "/sections/header",
    ),
    template(
        "Body.flow",
        r#"{"sections":{"body":{"type":"flow"}}}"#,
        "/sections/body",
    ),
    template(
        "BorderWidth",
        r#"{"styles":{"a":{"borderWidth":{}}},"sections":{"body":{"type":"absolute"}}}"#,
        "/styles/a/borderWidth",
    ),
    template(
        "BoxSpec",
        r#"{"sections":{"body":{"type":"flow","box":{"x":0,"y":0,"w":10,"h":10}}}}"#,
        "/sections/body/box",
    ),
    template(
        "CharGridSpec",
        r#"{"sections":{"body":{"type":"absolute","items":[
            {"type":"char_grid","grid":{"charsPerLine":4,"lines":4}}]}}}"#,
        "/sections/body/items/0/grid",
    ),
    template(
        "Column",
        r#"{"sections":{"body":{"type":"flow","items":[
            {"type":"table","data":{"key":"rows"},"columns":[{"data":{"key":"name"}}]}]}}}"#,
        "/sections/body/items/0/columns/0",
    ),
    template(
        "EdgeMapRepr",
        r#"{"sections":{"body":{"type":"absolute","items":[
            {"type":"text","box":{"margin":{}}}]}}}"#,
        "/sections/body/items/0/box/margin",
    ),
    template(
        "GridSpec",
        r#"{"sections":{"body":{"type":"absolute","items":[
            {"type":"repeat","data":{"key":"rows"},"cell":{},"grid":{}}]}}}"#,
        "/sections/body/items/0/grid",
    ),
    template(
        "HeaderGroup",
        r#"{"sections":{"body":{"type":"flow","items":[
            {"type":"table","data":{"key":"rows"},"headerGroups":[{"span":1}],"columns":[
                {"data":{"key":"a"}},{"data":{"key":"b"}},{"data":{"key":"c"}},{"data":{"key":"d"}}]}]}}}"#,
        "/sections/body/items/0/headerGroups/0",
    ),
    template(
        "InsetSpec",
        r#"{"sections":{"body":{"type":"absolute","items":[
            {"type":"text","box":{"padding":{}}}]}}}"#,
        "/sections/body/items/0/box/padding",
    ),
    template(
        "Item.char_grid",
        r#"{"sections":{"body":{"type":"absolute","items":[
            {"type":"char_grid","grid":{"charsPerLine":4,"lines":4}}]}}}"#,
        ITEM,
    ),
    template(
        "Item.repeat_flow",
        r#"{"sections":{"body":{"type":"flow","items":[
            {"type":"repeat_flow","data":{"key":"rows"},"item":{}}]}}}"#,
        ITEM,
    ),
    template(
        "Item.table",
        r#"{"sections":{"body":{"type":"flow","items":[
            {"type":"table","data":{"key":"rows"},"columns":[{"data":{"key":"name"}}]}]}}}"#,
        ITEM,
    ),
    template(
        "Item.text",
        r#"{"sections":{"body":{"type":"absolute","items":[{"type":"text"}]}}}"#,
        ITEM,
    ),
    template(
        "LineStyle",
        r#"{"sections":{"body":{"type":"absolute","items":[
            {"type":"line","from":{"x":0,"y":0},"to":{"x":10,"y":0},"style":{}}]}}}"#,
        "/sections/body/items/0/style",
    ),
    template(
        "MarkBinding",
        r#"{"sections":{"body":{"type":"absolute","items":[
            {"type":"ellipse","data":{"key":"a"}}]}}}"#,
        "/sections/body/items/0/data",
    ),
    template(
        "OptBox",
        r#"{"sections":{"body":{"type":"absolute","items":[{"type":"text","box":{}}]}}}"#,
        "/sections/body/items/0/box",
    ),
    template(
        "PageSize",
        r#"{"page":{"size":{"w":100,"h":100}},"sections":{"body":{"type":"absolute"}}}"#,
        "/page/size",
    ),
    template(
        "PageSpec",
        r#"{"page":{},"sections":{"body":{"type":"absolute"}}}"#,
        "/page",
    ),
    template(
        "PointSpec.@x",
        r#"{"sections":{"body":{"type":"absolute","items":[
            {"type":"line","from":{"x":0,"y":0},"to":{"x":10,"y":0}}]}}}"#,
        "/sections/body/items/0/from",
    ),
    template(
        "RowSpec",
        r#"{"sections":{"body":{"type":"flow","items":[
            {"type":"table","data":{"key":"rows"},"columns":[{"data":{"key":"name"}}],"row":{}}]}}}"#,
        "/sections/body/items/0/row",
    ),
    Holder {
        form: "Schema",
        root: Root::Definitions,
        document: r#"{"type":"object","properties":{"a":{"type":"number"}}}"#,
        at: "/properties/a",
    },
    template(
        "Style",
        r#"{"styles":{"a":{}},"sections":{"body":{"type":"absolute"}}}"#,
        "/styles/a",
    ),
    template(
        "TableHeaderSpec",
        r#"{"sections":{"body":{"type":"flow","items":[
            {"type":"table","data":{"key":"rows"},"columns":[{"data":{"key":"name"}}],"header":{}}]}}}"#,
        "/sections/body/items/0/header",
    ),
    template(
        "Template",
        r#"{"sections":{"body":{"type":"absolute"}}}"#,
        "",
    ),
    template(
        "TextCombineUpright",
        r#"{"styles":{"a":{"textCombineUpright":{"digits":2}}},
            "sections":{"body":{"type":"absolute"}}}"#,
        "/styles/a/textCombineUpright",
    ),
    template(
        "TextMark",
        r#"{"sections":{"body":{"type":"absolute","items":[{"type":"text","mark":{}}]}}}"#,
        "/sections/body/items/0/mark",
    ),
    template(
        "VisibleBinding",
        r#"{"sections":{"body":{"type":"absolute","items":[
            {"type":"text","visible":{"key":"a"}}]}}}"#,
        "/sections/body/items/0/visible",
    ),
];
