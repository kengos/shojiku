"""A templates.yml that is a link, and a root that is one, driven from the
client: the file is used when it is inside the root after every link is followed,
and refused before the engine is asked for anything when it is not.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from conftest import source_template, text_item

TEMPLATE = source_template(text_item("customer.name"))


def definitions(key: str) -> str:
    return (
        '{"version":"0.2.0","type":"object","properties":{"customer":{"type":"object",'
        f'"properties":{{"{key}":{{"type":"string"}}}}}}}}}}'
    )


def switch_when_followed(patch: pytest.MonkeyPatch, link: Path, target: str) -> None:
    """Points ``link`` at ``target`` as soon as it has been followed once."""
    resolve = Path.resolve

    def switching(path: Path, strict: bool = False) -> Path:
        real = resolve(path, strict)
        if path == link:
            link.unlink()
            link.symlink_to(target)
        return real

    patch.setattr(Path, "resolve", switching)


class Tree:
    """A temporary directory holding a template root at `root/`."""

    def __init__(self, base: Path) -> None:
        self.base = base
        (base / "root/receipt").mkdir(parents=True)

    def write(self, path: str, content: str = TEMPLATE) -> Path:
        file = self.base / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(content, encoding="utf-8")
        return file

    def link(self, target: str | Path, path: str) -> None:
        file = self.base / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.symlink_to(target)


class Recorder:
    """A logger, to see whether the engine was asked to render."""

    def __init__(self) -> None:
        self.lines: list[str] = []

    def debug(self, line: str) -> None:
        self.lines.append(line)

    @property
    def renders(self) -> int:
        return sum(line.startswith("shojiku generate") for line in self.lines)


@pytest.fixture
def tree(tmp_path: Path) -> Tree:
    return Tree(tmp_path)


@pytest.fixture
def recorder() -> Recorder:
    return Recorder()


@pytest.fixture
def generate(tree: Tree, recorder: Recorder, make_client: Any) -> Any:
    def run(root: str = "root") -> Any:
        client = make_client(templates=str(tree.base / root), logger=recorder)
        return client.generate("receipt", {"customer": {"name": "Yamada Shoji K.K."}})

    return run


def whole(result: Any) -> tuple[Any, ...]:
    failure = result.failure
    cause = failure.cause
    return (
        result.diagnostics,
        failure.step,
        failure.kind,
        failure.message,
        None if cause is None else (cause.step, cause.kind, cause.cause),
    )


ESCAPE = (
    [],
    "generate",
    "template_escapes_root",
    "the template resolves outside the template root",
    None,
)
UNREADABLE = (
    [],
    "generate",
    "template_unreadable",
    "the template could not be read",
    ("generate", "io", None),
)


class TestATemplatesYmlThatLeadsOutOfTheRoot:
    def test_refuses_an_absolute_link(self, tree: Tree, generate: Any, recorder: Recorder) -> None:
        tree.link(tree.write("outside/templates.yml"), "root/receipt/templates.yml")

        assert whole(generate()) == ESCAPE
        assert recorder.renders == 0

    def test_refuses_a_relative_link(self, tree: Tree, generate: Any) -> None:
        tree.write("outside/templates.yml")
        tree.link("../../outside/templates.yml", "root/receipt/templates.yml")

        assert whole(generate()) == ESCAPE

    def test_refuses_a_link_that_leaves_through_another_link(
        self, tree: Tree, generate: Any
    ) -> None:
        tree.write("outside/templates.yml")
        tree.link("../outside", "root/hop")
        tree.link("../hop/templates.yml", "root/receipt/templates.yml")

        assert whole(generate()) == ESCAPE

    def test_refuses_a_link_into_a_sibling_sharing_the_roots_prefix(
        self, tree: Tree, generate: Any
    ) -> None:
        tree.link(tree.write("root-evil/templates.yml"), "root/receipt/templates.yml")

        assert whole(generate()) == ESCAPE

    def test_is_reported_before_a_definitions_yml_that_leads_out_too(
        self, tree: Tree, generate: Any
    ) -> None:
        tree.link(tree.write("outside/templates.yml"), "root/receipt/templates.yml")
        tree.link(tree.write("outside/definitions.yml", "{}"), "root/receipt/definitions.yml")

        assert whole(generate()) == ESCAPE


@pytest.mark.parametrize(
    "target",
    [
        pytest.param("nowhere.yml", id="dangling"),
        pytest.param("../../outside/nowhere.yml", id="dangling-out-of-the-root"),
        pytest.param("templates.yml", id="never-ending"),
        pytest.param("../receipt", id="to-a-directory-in-the-root"),
    ],
)
def test_calls_a_link_to_no_file_unreadable(tree: Tree, generate: Any, target: str) -> None:
    tree.link(target, "root/receipt/templates.yml")

    assert whole(generate()) == UNREADABLE


def test_follows_a_templates_yml_to_a_file_elsewhere_in_the_root(
    tree: Tree, generate: Any, recorder: Recorder
) -> None:
    tree.write("root/_shared/templates.yml")
    tree.link("../_shared/templates.yml", "root/receipt/templates.yml")

    assert generate().success
    assert recorder.renders == 1


# The path that was checked is the one that is opened, so a link that leads
# elsewhere by then makes no difference.
@pytest.mark.parametrize("name", ["templates.yml", "definitions.yml"])
def test_opens_the_file_it_followed_not_the_link(
    tree: Tree, generate: Any, monkeypatch: pytest.MonkeyPatch, name: str
) -> None:
    tree.write("root/_shared/templates.yml")
    tree.write("root/_shared/definitions.yml", definitions("name"))
    tree.write(f"outside/{name}", "not what was checked")
    tree.link("../_shared/templates.yml", "root/receipt/templates.yml")
    tree.link("../_shared/definitions.yml", "root/receipt/definitions.yml")
    switch_when_followed(monkeypatch, tree.base / "root/receipt" / name, f"../../outside/{name}")

    assert generate().success


class TestARootThatIsALink:
    # One release beside another, and the root is the link to the current one.
    # Only the old one declares the key the template binds, so a render that used
    # any other definitions with it does not succeed.
    @pytest.fixture(autouse=True)
    def _releases(self, tree: Tree) -> None:
        for release, key in (("old", "name"), ("new", "rank")):
            tree.write(f"{release}/_shared/templates.yml")
            tree.write(f"{release}/_shared/definitions.yml", definitions(key))
            tree.link("../_shared/templates.yml", f"{release}/receipt/templates.yml")
            tree.link("../_shared/definitions.yml", f"{release}/receipt/definitions.yml")
        tree.link("old", "current")

    def test_follows_links_inside_it(self, generate: Any) -> None:
        assert generate("current").success

    def test_keeps_to_one_release_when_the_link_is_switched_on_the_way(
        self, tree: Tree, generate: Any, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        switch_when_followed(monkeypatch, tree.base / "current", "new")

        assert generate("current").success
