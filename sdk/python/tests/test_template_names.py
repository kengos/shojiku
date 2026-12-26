"""Template names no file can be found by, driven from the client: a name arrives
with a request, so each of these is a failed result and none of them raises.
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

import pytest

from conftest import source_template, text_item

# Python 3.11 and 3.12 raise RuntimeError for a link that never ends, 3.13 and
# later an OSError, each with words of its own.
LOOP = "Symlink loop" if sys.version_info < (3, 13) else "Too many levels of symbolic"


@pytest.fixture
def root(tmp_path: Path) -> Path:
    root = tmp_path / "root"
    (root / "receipt").mkdir(parents=True)
    (root / "receipt/templates.yml").write_text(
        source_template(text_item("customer.name")), encoding="utf-8"
    )
    return root


@pytest.mark.parametrize(
    ("name", "reason"),
    [
        pytest.param("x" * 300, "File name too long", id="longer-than-a-file-name"),
        pytest.param("loop", LOOP, id="a-link-that-never-ends"),
        # A lone surrogate is a str no file system path can be made of.
        pytest.param("receipt\ud800", "surrogates not allowed", id="a-lone-surrogate"),
        # There is such a directory, but its name is not text the engine can be given.
        pytest.param("receipt\udcff", "surrogates not allowed", id="a-directory-not-in-utf-8"),
    ],
)
def test_refuses(root: Path, make_client: Any, name: str, reason: str) -> None:
    (root / "loop").symlink_to("loop")
    (root / "receipt\udcff").mkdir()

    result = make_client(templates=str(root)).generate(name, {"customer": {"name": "x"}})

    assert result.failed
    assert result.diagnostics == []
    failure = result.failure
    assert (failure.step, failure.kind, failure.message) == (
        "generate",
        "template_not_found",
        "no template by that name",
    )
    assert (failure.cause.step, failure.cause.kind, failure.cause.cause) == ("generate", "io", None)
    assert reason in failure.cause.message
