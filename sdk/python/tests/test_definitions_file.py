"""Naming the definitions file of a template root, driven from the client: the
file a template's definitions are read from, and what happens when it is not
there. A name nobody set and a name somebody set differ in more than the name —
the second makes the file REQUIRED — so both halves are here.
"""

from __future__ import annotations

import os
import signal
import sys
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest

import shojiku
from conftest import source_template, text_item

# The template binds `customer.rank`. NARROW does not declare it, so a render
# that USED these definitions is refused with exactly the diagnostics below,
# while a render that used none, or WIDE, has nothing to say.
TEMPLATE = source_template(text_item("customer.rank"))
NARROW = (
    '{"version":"0.2.0","type":"object","properties":{"customer":{"type":"object",'
    '"properties":{"name":{"type":"string","title":"名前"}}}}}'
)
WIDE = (
    '{"version":"0.2.0","type":"object","properties":{"customer":{"type":"object",'
    '"properties":{"name":{"type":"string"},"rank":{"type":"string"}}}}}'
)

SEPARATOR = (
    "a name is one segment, so `/` and `\\` are never part of it "
    "(which is also what makes `..` traversal impossible)"
)
CONTROL = "it contains a control character"
DRIVE = "it is drive-relative, which Windows resolves against that drive's current directory"
DEVICE = "it is a reserved device name on Windows"
NOTHING_LEFT = "nothing is left of it once trailing dots and spaces are removed"
NOT_REGULAR = "the file is not a regular file"
NOT_UTF8 = "the file is not valid UTF-8"


class Tree:
    """A temporary directory holding a template root at `root/`."""

    def __init__(self, base: Path) -> None:
        self.base = base
        self.root = str(base / "root")
        self.write("root/receipt/templates.yml", TEMPLATE)

    def write(self, path: str, content: str | bytes) -> Path:
        file = self.base / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(content.encode() if isinstance(content, str) else content)
        return file

    def link(self, target: str | Path, path: str) -> None:
        file = self.base / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.symlink_to(target)


@pytest.fixture
def tree(tmp_path: Path) -> Tree:
    return Tree(tmp_path)


def render(client: shojiku.Client) -> Any:
    return client.generate("receipt", {"customer": {"name": "Yamada Shoji K.K.", "rank": "gold"}})


@pytest.fixture
def generate(tree: Tree, make_client: Any) -> Any:
    def run(definitions_file: Any = None, **overrides: Any) -> Any:
        return render(
            make_client(templates=tree.root, definitions_file=definitions_file, **overrides)
        )

    return run


def expect_narrow_used(result: Any) -> None:
    assert result.failed
    assert result.failure.kind == "document"
    assert [(d.code, d.path, d.severity) for d in result.diagnostics] == [
        ("params_unknown_key", None, "warning"),
        ("unknown_data_key", "sections.body.items[0]", "error"),
    ]


def expect_nothing_undeclared(result: Any) -> None:
    assert result.success
    assert result.diagnostics == []


def whole(failure: Any) -> tuple[Any, ...]:
    cause = failure.cause
    return (
        failure.step,
        failure.kind,
        failure.message,
        None if cause is None else (cause.step, cause.kind, cause.cause),
    )


def expect_unreadable(result: Any, name: str, reason: str) -> None:
    assert result.failed
    assert result.diagnostics == []
    assert whole(result.failure) == (
        "generate",
        "definitions_unreadable",
        f"the definitions file `{name}` could not be read",
        ("generate", "io", None),
    )
    assert reason in result.failure.cause.message


def expect_escape(result: Any) -> None:
    assert result.failed
    assert result.diagnostics == []
    assert whole(result.failure) == (
        "generate",
        "definitions_escapes_root",
        "the definitions file resolves outside the template root",
        None,
    )


class TestWhenNoNameIsSet:
    def test_uses_definitions_yml(self, tree: Tree, generate: Any) -> None:
        tree.write("root/receipt/definitions.yml", NARROW)

        expect_narrow_used(generate())

    def test_renders_without_definitions_when_there_is_no_definitions_yml(
        self, generate: Any
    ) -> None:
        expect_nothing_undeclared(generate())

    def test_does_not_go_looking_for_a_file_by_another_name(
        self, tree: Tree, generate: Any
    ) -> None:
        tree.write("root/receipt/definitions.json", NARROW)

        expect_nothing_undeclared(generate())


class TestWhenANameIsSet:
    def test_uses_the_file_by_that_name(self, tree: Tree, generate: Any) -> None:
        tree.write("root/receipt/definitions.json", NARROW)

        expect_narrow_used(generate("definitions.json"))

    def test_renders_a_template_that_keeps_to_what_the_file_declares(
        self, tree: Tree, generate: Any
    ) -> None:
        tree.write("root/receipt/definitions.json", WIDE)

        expect_nothing_undeclared(generate("definitions.json"))

    def test_ignores_a_definitions_yml_beside_it(self, tree: Tree, generate: Any) -> None:
        tree.write("root/receipt/definitions.json", NARROW)
        tree.write("root/receipt/definitions.yml", WIDE)

        expect_narrow_used(generate("definitions.json"))

    def test_does_not_fall_back_to_definitions_yml_when_the_named_file_is_missing(
        self, tree: Tree, generate: Any
    ) -> None:
        tree.write("root/receipt/definitions.yml", WIDE)

        expect_unreadable(
            generate("definitions.json"), "definitions.json", "No such file or directory"
        )

    # Naming the default is how an application says "required".
    def test_requires_definitions_yml_once_it_is_named(self, generate: Any) -> None:
        expect_unreadable(
            generate("definitions.yml"), "definitions.yml", "No such file or directory"
        )

    def test_reports_the_template_first_when_neither_file_can_be_read(
        self, tree: Tree, generate: Any
    ) -> None:
        (tree.base / "root/receipt/templates.yml").unlink()

        failure = generate("definitions.json").failure

        assert whole(failure) == (
            "generate",
            "template_unreadable",
            "the template could not be read",
            ("generate", "io", None),
        )

    def test_accepts_utf8_with_a_byte_order_mark(self, tree: Tree, generate: Any) -> None:
        tree.write("root/receipt/definitions.json", b"\xef\xbb\xbf" + NARROW.encode())

        expect_narrow_used(generate("definitions.json"))

    # A named file reaches the engine as the same text an unnamed one does.
    def test_passes_the_text_on_as_an_unnamed_file_is(self, tree: Tree, make_client: Any) -> None:
        tree.write("root/receipt/definitions.yml", b"\xef\xbb\xbfa: 1\r\nb: 2\r\n")

        def read(definitions_file: str | None) -> str | None:
            client = make_client(templates=tree.root, definitions_file=definitions_file)
            return client.template_root.resolve("receipt").definitions

        assert read("definitions.yml") == read(None) == "\ufeffa: 1\nb: 2\n"


@pytest.fixture
def alarm() -> Iterator[None]:
    """Fails a test that blocks, instead of hanging the run."""

    def give_up(*_: object) -> None:
        raise AssertionError("blocked opening the definitions file")

    previous = signal.signal(signal.SIGALRM, give_up)
    signal.alarm(10)
    yield
    signal.alarm(0)
    signal.signal(signal.SIGALRM, previous)


# What cannot be followed to a file is no definitions, and only what is followed
# to a place outside the root is refused.
class TestADefinitionsYmlNobodyNamedThatIsNotAPlainFile:
    def test_refuses_a_link_out_of_the_root(self, tree: Tree, generate: Any) -> None:
        tree.link(tree.write("outside/definitions.yml", NARROW), "root/receipt/definitions.yml")

        expect_escape(generate())

    def test_refuses_a_link_to_a_directory_outside_the_root(
        self, tree: Tree, generate: Any
    ) -> None:
        tree.write("outside/x", "")
        tree.link("../../outside", "root/receipt/definitions.yml")

        expect_escape(generate())

    def test_refuses_a_link_into_a_sibling_sharing_the_roots_prefix(
        self, tree: Tree, generate: Any
    ) -> None:
        tree.link(tree.write("root-evil/definitions.yml", NARROW), "root/receipt/definitions.yml")

        expect_escape(generate())

    def test_follows_a_link_to_a_file_elsewhere_in_the_root(
        self, tree: Tree, generate: Any
    ) -> None:
        tree.write("root/_shared/definitions.yml", NARROW)
        tree.link("../_shared/definitions.yml", "root/receipt/definitions.yml")

        expect_narrow_used(generate())

    @pytest.mark.parametrize(
        "target",
        [
            pytest.param("nowhere.yml", id="dangling"),
            pytest.param("../../outside/nowhere.yml", id="dangling-out-of-the-root"),
            pytest.param("definitions.yml", id="never-ending"),
            pytest.param("templates.yml/definitions.yml", id="through-a-file"),
            pytest.param("../receipt", id="to-a-directory-in-the-root"),
        ],
    )
    def test_renders_without_definitions_for_a_link(
        self, tree: Tree, generate: Any, target: str
    ) -> None:
        tree.link(target, "root/receipt/definitions.yml")

        expect_nothing_undeclared(generate())

    def test_renders_without_definitions_for_a_directory(self, tree: Tree, generate: Any) -> None:
        (tree.base / "root/receipt/definitions.yml").mkdir()

        expect_nothing_undeclared(generate())

    @pytest.mark.usefixtures("alarm")
    def test_renders_without_definitions_for_a_fifo_unopened(
        self, tree: Tree, generate: Any
    ) -> None:
        os.mkfifo(tree.base / "root/receipt/definitions.yml")

        expect_nothing_undeclared(generate())


# The gate runs as root, which ignores permission bits, so "unreadable" is made
# out of a directory rather than out of a mode.
class TestANamedFileThatCannotBeRead:
    def test_refuses_a_directory(self, tree: Tree, generate: Any) -> None:
        (tree.base / "root/receipt/definitions.json").mkdir()

        expect_unreadable(generate("definitions.json"), "definitions.json", NOT_REGULAR)

    # Opening a FIFO nobody writes to blocks, so it has to be refused unopened.
    @pytest.mark.usefixtures("alarm")
    def test_refuses_a_fifo_without_opening_it(self, tree: Tree, generate: Any) -> None:
        os.mkfifo(tree.base / "root/receipt/definitions.json")

        expect_unreadable(generate("definitions.json"), "definitions.json", NOT_REGULAR)

    def test_bounds_the_name_it_echoes_back(self, generate: Any) -> None:
        expect_unreadable(generate("x" * 100), "x" * 80, "No such file or directory")

    # A lone surrogate is a str no file system path can be made of.
    def test_refuses_a_name_the_file_system_cannot_spell(self, generate: Any) -> None:
        expect_unreadable(generate("a\ud800"), "a\ud800", "surrogates not allowed")

    def test_refuses_a_dangling_link(self, tree: Tree, generate: Any) -> None:
        tree.link("nowhere.json", "root/receipt/definitions.json")

        expect_unreadable(
            generate("definitions.json"), "definitions.json", "No such file or directory"
        )

    # There is nothing outside the root to have resolved to.
    def test_calls_a_dangling_link_out_of_the_root_unreadable(
        self, tree: Tree, generate: Any
    ) -> None:
        tree.link("../../outside/nowhere.json", "root/receipt/definitions.json")

        expect_unreadable(
            generate("definitions.json"), "definitions.json", "No such file or directory"
        )

    # Python 3.11 and 3.12 raise RuntimeError for this, 3.13 and later an
    # OSError, each with words of its own.
    def test_refuses_a_link_that_never_ends(self, tree: Tree, generate: Any) -> None:
        tree.link("definitions.json", "root/receipt/definitions.json")
        reason = "Symlink loop" if sys.version_info < (3, 13) else "Too many levels of symbolic"

        expect_unreadable(generate("definitions.json"), "definitions.json", reason)

    def test_refuses_a_file_in_shift_jis(self, tree: Tree, generate: Any) -> None:
        tree.write("root/receipt/definitions.json", NARROW.encode("shift_jis"))

        expect_unreadable(generate("definitions.json"), "definitions.json", NOT_UTF8)

    def test_refuses_a_file_in_utf16_with_a_byte_order_mark(
        self, tree: Tree, generate: Any
    ) -> None:
        tree.write("root/receipt/definitions.json", ("\ufeff" + NARROW).encode("utf-16-le"))

        expect_unreadable(generate("definitions.json"), "definitions.json", NOT_UTF8)


class TestANamedFileThatIsALink:
    def test_follows_a_relative_link_to_a_file_elsewhere_in_the_root(
        self, tree: Tree, generate: Any
    ) -> None:
        tree.write("root/_shared/definitions.json", NARROW)
        tree.link("../_shared/definitions.json", "root/receipt/definitions.json")

        expect_narrow_used(generate("definitions.json"))

    def test_follows_an_absolute_link_to_a_file_elsewhere_in_the_root(
        self, tree: Tree, generate: Any
    ) -> None:
        shared = tree.write("root/_shared/definitions.json", NARROW)
        tree.link(shared, "root/receipt/definitions.json")

        expect_narrow_used(generate("definitions.json"))

    def test_refuses_a_link_to_the_root_itself(self, tree: Tree, generate: Any) -> None:
        tree.link("..", "root/receipt/definitions.json")

        expect_unreadable(generate("definitions.json"), "definitions.json", NOT_REGULAR)

    def test_refuses_a_link_out_of_the_root(self, tree: Tree, generate: Any) -> None:
        outside = tree.write("outside/definitions.json", NARROW)
        tree.link(outside, "root/receipt/definitions.json")

        expect_escape(generate("definitions.json"))

    def test_refuses_a_link_to_a_directory_outside_the_root(
        self, tree: Tree, generate: Any
    ) -> None:
        tree.write("outside/x", "")
        tree.link(tree.base / "outside", "root/receipt/definitions.json")

        expect_escape(generate("definitions.json"))

    def test_refuses_a_definitions_yml_that_links_out_once_it_is_named(
        self, tree: Tree, generate: Any
    ) -> None:
        tree.link(tree.write("outside/definitions.yml", NARROW), "root/receipt/definitions.yml")

        expect_escape(generate("definitions.yml"))

    def test_refuses_a_link_into_a_sibling_sharing_the_roots_prefix(
        self, tree: Tree, generate: Any
    ) -> None:
        evil = tree.write("root-evil/definitions.json", NARROW)
        tree.link(evil, "root/receipt/definitions.json")

        expect_escape(generate("definitions.json"))


# The working directory is restored by `monkeypatch` before the next test runs.
class TestTheShapeOfTheRoot:
    @pytest.mark.parametrize(("directory", "root"), [("root", "."), ("", "root/")])
    def test_accepts_a_root_written_relatively(
        self,
        tree: Tree,
        make_client: Any,
        monkeypatch: pytest.MonkeyPatch,
        directory: str,
        root: str,
    ) -> None:
        shared = tree.write("root/_shared/definitions.json", NARROW)
        tree.link(shared, "root/receipt/definitions.json")
        monkeypatch.chdir(tree.base / directory)

        expect_narrow_used(render(make_client(templates=root, definitions_file="definitions.json")))


class TestWhereTheNameComesFrom:
    @pytest.fixture(autouse=True)
    def _both_files(self, tree: Tree) -> None:
        tree.write("root/receipt/narrow.json", NARROW)
        tree.write("root/receipt/wide.json", WIDE)

    def test_takes_the_configured_name_when_the_client_is_given_none(self, generate: Any) -> None:
        shojiku.configure(definitions_file="narrow.json")

        expect_narrow_used(generate())

    def test_prefers_the_clients_own_name_to_the_configured_one(self, generate: Any) -> None:
        shojiku.configure(definitions_file="narrow.json")

        expect_nothing_undeclared(generate("wide.json"))

    def test_uses_the_name_on_a_strict_client(self, generate: Any) -> None:
        expect_narrow_used(generate("narrow.json", strict=True))

    def test_uses_the_name_with_the_root_from_the_environment(
        self, tree: Tree, make_client: Any, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setenv("SHOJIKU_TEMPLATE_ROOT", tree.root)

        built = make_client(templates=None, definitions_file="narrow.json", env=True)

        expect_narrow_used(render(built))


def refused(name: Any) -> str:
    """The message a client with this name, and no engine to open, is refused with."""
    with pytest.raises(shojiku.UsageError) as caught:
        shojiku.Client(definitions_file=name, library="/nonexistent", env=False)
    return str(caught.value)


# The name is an application's setting rather than a request, so a bad one is
# misuse, raised where the client is built: before the engine is opened, and
# whether or not a template root is configured.
class TestNamesItRefuses:
    @pytest.mark.parametrize(
        ("name", "echoed", "reason"),
        [
            pytest.param("/etc/passwd", "/etc/passwd", SEPARATOR, id="posix-absolute"),
            pytest.param(
                "C:\\Windows\\system32", "C:\\Windows\\system32", SEPARATOR, id="windows-absolute"
            ),
            pytest.param("C:receipt", "C:receipt", DRIVE, id="drive-relative"),
            pytest.param("\\\\host\\share", "\\\\host\\share", SEPARATOR, id="unc"),
            pytest.param("../definitions.yml", "../definitions.yml", SEPARATOR, id="traversal"),
            pytest.param(
                "receipt/../../etc", "receipt/../../etc", SEPARATOR, id="traversal-middle"
            ),
            pytest.param("business/receipt", "business/receipt", SEPARATOR, id="nested-posix"),
            pytest.param("business\\receipt", "business\\receipt", SEPARATOR, id="nested-windows"),
            pytest.param("rec\x00eipt", "receipt", CONTROL, id="nul-byte"),
            pytest.param("receipt\nextra", "receiptextra", CONTROL, id="newline"),
            pytest.param("rec\x7feipt", "receipt", CONTROL, id="del"),
            # Nothing is left of this one either; the control character is said first.
            pytest.param("..\n", "..", CONTROL, id="dots-and-newline"),
            pytest.param("CON", "CON", DEVICE, id="con"),
            pytest.param("nul", "nul", DEVICE, id="lowercase-device"),
            pytest.param("PRN.yml", "PRN.yml", DEVICE, id="device-extension"),
            pytest.param("COM1", "COM1", DEVICE, id="serial-device"),
            pytest.param("LPT9", "LPT9", DEVICE, id="printer-device"),
            pytest.param("CON.", "CON.", DEVICE, id="device-dot"),
            pytest.param("CON ", "CON ", DEVICE, id="device-space"),
            pytest.param(".", ".", NOTHING_LEFT, id="current-directory"),
            pytest.param("..", "..", NOTHING_LEFT, id="parent-directory"),
            pytest.param("...", "...", NOTHING_LEFT, id="dots"),
            pytest.param(". . ", ". . ", NOTHING_LEFT, id="dots-and-spaces"),
            pytest.param(".\u3000", ".\u3000", NOTHING_LEFT, id="dot-ideographic-space"),
            pytest.param("x" * 200 + "/", "x" * 80, SEPARATOR, id="long-bounded"),
        ],
    )
    def test_refuses(self, name: str, echoed: str, reason: str) -> None:
        assert refused(name) == f"`{echoed}` is not a definitions file name: {reason}"

    # One list of blanks for every SDK, rather than each language's own.
    @pytest.mark.parametrize(
        "name",
        ["", "   ", " \t\n\v\f\r", "\u3000\u3000"],
        ids=["empty", "spaces", "ascii-whitespace", "ideographic-spaces"],
    )
    def test_refuses_as_empty(self, name: str) -> None:
        assert refused(name) == "a definitions file name must not be empty"

    @pytest.mark.parametrize(
        ("value", "type_name"),
        [(b"definitions.json", "bytes"), (7, "int"), (False, "bool"), (Path("d"), "PosixPath")],
    )
    def test_refuses_a_value_that_is_not_a_str(self, value: object, type_name: str) -> None:
        assert refused(value) == f"a definitions file name must be a str; got {type_name}"

    def test_refuses_a_configured_name_when_a_client_is_built_not_when_it_is_set(self) -> None:
        shojiku.configure(definitions_file="..")

        assert refused(None) == f"`..` is not a definitions file name: {NOTHING_LEFT}"


# What the rules above must not catch: dots and spaces are refused only when
# nothing else is there.
class TestNamesItAccepts:
    # U+00A0 is blank to `str.strip`, and is not on the contract's list.
    @pytest.mark.parametrize(
        "name",
        [".definitions", "..definitions.json", "my definitions.json", "定義.json", "\u00a0"],
    )
    def test_reads(self, tree: Tree, generate: Any, name: str) -> None:
        tree.write(f"root/receipt/{name}", NARROW)

        expect_narrow_used(generate(name))

    # The constructor takes it, so it is the missing file that is reported.
    def test_looks_for_a_name_that_is_only_a_no_break_space(self, generate: Any) -> None:
        expect_unreadable(generate("\u00a0"), "\u00a0", "No such file or directory")
