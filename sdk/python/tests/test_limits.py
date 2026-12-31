"""The ``limits`` setting, driven from the client: how large a document may be.

The engine checks the keys and the values, so what is asserted here is what
reaches it, and what an application sees when it says no.
"""

from __future__ import annotations

import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import pytest

import shojiku
from shojiku.library import Library


def pages(count: int) -> str:
    """One item to a page: an item is 25 pt high and the flow is 30."""
    item = "      - { type: text, text: x, box: { h: 25 } }\n"
    return (
        "page: { margin: 0 }\nsections:\n  body:\n    type: flow\n"
        f"    box: {{ x: 0, y: 0, w: 400, h: 30 }}\n    items:\n{item * count}"
    )


@pytest.fixture
def render(make_client: Any) -> Any:
    def build(count: int = 2, params: Any = None, **settings: Any) -> Any:
        return make_client(**settings).generate_source(template=pages(count), params=params)

    return build


def invalid_limit(message: str) -> str:
    error = {"kind": "invalid_limit", "message": message, "step": "request"}
    return f"the engine refused the call (status 3): {json.dumps(error, separators=(',', ':'))}"


def codes(result: Any) -> list[str]:
    return [diagnostic.code for diagnostic in result.diagnostics]


class TestADocumentAndItsLimit:
    def test_refuses_a_document_over_a_lowered_limit_and_names_the_limit(self, render: Any) -> None:
        result = render(limits={"max_pages": 1})

        assert result.failed
        assert result.failure.kind == "document"
        overflow = next(d for d in result.diagnostics if d.code == "page_overflow")
        assert (overflow.args["max"], overflow.args["setting"]) == (1, "maxPages")

    def test_takes_a_document_over_the_default_once_the_limit_is_raised(self, render: Any) -> None:
        assert "page_overflow" in codes(render(501))
        assert render(501, limits={"max_pages": 501}).unwrap().page_count == 501

    def test_names_the_limit_at_the_end_of_the_message_for_a_source_not_read(
        self, render: Any
    ) -> None:
        result = render(limits={"max_template_bytes": 100})

        assert result.failure.kind == "parse"
        assert result.failure.message == (
            f"template is over a limit: the input is {len(pages(2))} bytes, "
            "over the 100-byte input cap (`maxTemplateBytes`)"
        )

    def test_limits_a_template_of_the_template_root_too(self, make_client: Any) -> None:
        result = make_client(limits={"max_template_bytes": 100}).generate("receipt")

        assert result.failure.message.endswith("(`maxTemplateBytes`)")

    def test_limits_the_request_that_carries_the_sources(self, render: Any) -> None:
        with pytest.raises(shojiku.UsageError) as caught:
            render(limits={"max_request_bytes": 100})

        assert str(caught.value).startswith("the engine refused the call (status 4): ")
        assert str(caught.value).endswith('100-byte cap (`maxRequestBytes`)","step":"call"}')

    def test_takes_a_request_over_the_default_once_the_limit_is_raised(self, render: Any) -> None:
        params = "{}" + " " * (4 * 1024 * 1024)

        with pytest.raises(shojiku.UsageError, match="maxRequestBytes"):
            render(params=params)
        assert render(params=params, limits={"max_request_bytes": 8_388_608}).success


def test_limits_that_set_nothing_change_no_byte(render: Any) -> None:
    plain = render().unwrap().bytes

    assert render(limits={}).unwrap().bytes == plain
    assert render(limits=None).unwrap().bytes == plain
    assert render(limits={"max_pages": 2}).unwrap().bytes == plain


class TestAMistakeInTheLimits:
    @pytest.mark.parametrize(
        ("limits", "message"),
        [
            ({"max_pagez": 1}, "unknown limit `maxPagez`"),
            ({"max_2d_x": 1}, "unknown limit `max2dX`"),
            ({"max_pages": 0}, "the limit `maxPages` is 0; it must be from 1 to 4294967294"),
            ({"max_pages": -1}, "the limit `maxPages` must be a whole number"),
            ({"max_pages": 1.5}, "the limit `maxPages` must be a whole number"),
            ({"max_pages": 1000.0}, "the limit `maxPages` must be a whole number"),
            ({"max_pages": "10"}, "the limit `maxPages` must be a whole number"),
            ({"max_pages": True}, "the limit `maxPages` must be a whole number"),
            ({"max_pages": None}, "the limit `maxPages` must be a whole number"),
            ({"max_pages": 1, "maxPages": 2}, "the limit `maxPages` is given twice"),
            (
                {"max_pages": 0, "max": 1},
                "the limit `maxPages` is 0; it must be from 1 to 4294967294; unknown limit `max`",
            ),
        ],
    )
    def test_raises_the_engines_own_words(
        self, render: Any, limits: dict[str, Any], message: str
    ) -> None:
        with pytest.raises(shojiku.UsageError) as caught:
            render(limits=limits)

        assert str(caught.value) == invalid_limit(message)

    def test_is_found_by_the_first_render_and_stops_nothing_else(
        self,
        make_client: Any,
        rendered: shojiku.DocumentArtifact,
        signer: shojiku.LocalPem,
    ) -> None:
        wrong = make_client(limits={"max_pages": 0})

        assert "limits" in wrong.engine_info()
        assert wrong.sign(rendered, signer).success
        with pytest.raises(shojiku.UsageError, match="maxPages"):
            wrong.generate("receipt")

    def test_is_found_when_the_client_is_built_if_they_are_no_mapping(
        self, make_client: Any
    ) -> None:
        with pytest.raises(shojiku.UsageError) as caught:
            make_client(limits=[("max_pages", 1)])

        assert str(caught.value) == "`limits` must be a mapping; got list"

    @pytest.mark.parametrize(
        "limits", [{"max_pages": float("nan")}, {"max_pages": object()}, {"max\ud800": 1}]
    )
    def test_is_found_when_the_client_is_built_if_json_cannot_hold_them(
        self, make_client: Any, limits: dict[str, Any]
    ) -> None:
        with pytest.raises(shojiku.UsageError, match=r"^`limits` could not be serialized as UTF-8"):
            make_client(limits=limits)


class TestWhoseLimitsAClientHas:
    def test_takes_the_engines_own_spelling_of_a_key_as_well(self, render: Any) -> None:
        assert render(limits={"maxPages": 1}).failed

    def test_keeps_the_limits_it_was_built_with(self, make_client: Any) -> None:
        limits = {"max_pages": 1}
        built = make_client(limits=limits)
        limits["max_pages"] = 2

        assert built.generate_source(template=pages(2)).failed

    def test_takes_the_configured_limits_unless_it_has_its_own(self, render: Any) -> None:
        shojiku.configure(limits={"max_pages": 1})

        assert render().failed
        assert render(limits={"max_pages": 2}).success
        # The whole set is replaced, so neither of these has `max_pages`.
        assert render(limits={"max_list_entries": 5}).success
        assert render(limits={}).success

    def test_shares_them_with_no_other_client_also_while_both_render(
        self, make_client: Any
    ) -> None:
        clients = [make_client(limits={"max_pages": most}) for most in (1, 2, 3, 4)]
        template = pages(3)
        with ThreadPoolExecutor(max_workers=len(clients)) as pool:
            made = list(
                pool.map(lambda each: each.generate_source(template=template).success, clients * 5)
            )

        assert made == [False, False, True, True] * 5


@pytest.fixture
def older_library(engine_library: str, tmp_path: Path) -> str:
    """The real library with the capability and the function under other names
    of the same length: neither is found in it, as in an older one."""
    contents = Path(engine_library).read_bytes()
    for name, other in (
        (b"capi.limits", b"capi.limitz"),
        (b"shojiku_render_with\0", b"shojiku_render_wixh\0"),
    ):
        assert name in contents
        contents = contents.replace(name, other)
    path = tmp_path / Path(engine_library).name
    path.write_bytes(contents)
    return str(path)


class TestAskingTheEngineWhetherItTakesLimits:
    @pytest.fixture
    def asked(self, monkeypatch: pytest.MonkeyPatch) -> list[str]:
        """Filled with one entry each time a client made after this asks what
        its engine can do."""
        questions: list[str] = []
        bind = Library.function

        def recorded(self: Library, name: str, argtypes: Any, restype: Any) -> Any:
            function = bind(self, name, argtypes, restype)
            if name != "shojiku_engine_info":
                return function

            def ask(out: Any) -> Any:
                questions.append(name)
                return function(out)

            return ask

        monkeypatch.setattr(Library, "function", recorded)
        return questions

    def test_happens_once_for_a_client_that_renders_several_times(
        self, make_client: Any, asked: list[str]
    ) -> None:
        client = make_client(limits={"max_pages": 2})

        assert [client.generate_source(template=pages(2)).success for _ in range(3)] == [True] * 3
        assert asked == ["shojiku_engine_info"]

    def test_happens_again_after_a_refusal(
        self, make_client: Any, asked: list[str], older_library: str
    ) -> None:
        client = make_client(library=older_library, limits={"max_pages": 2})

        for _ in range(2):
            with pytest.raises(shojiku.AbiMismatchError):
                client.generate_source(template=pages(2))
        assert asked == ["shojiku_engine_info"] * 2


class TestAnEngineLibraryFromBeforeTheLimits:
    def test_renders_as_before_for_a_client_that_sets_none(
        self, render: Any, older_library: str
    ) -> None:
        assert render(library=older_library).unwrap().bytes == render().unwrap().bytes
        assert render(library=older_library, limits={}).success

    def test_is_refused_with_what_to_do_about_it_for_a_client_that_sets_one(
        self, render: Any, older_library: str
    ) -> None:
        with pytest.raises(shojiku.AbiMismatchError) as caught:
            render(library=older_library, limits={"max_pages": 2})

        assert str(caught.value) == (
            f"{older_library} does not advertise `capi.limits`, so it cannot take `limits`. "
            "Use an engine library of the same version as this package, or a newer one."
        )
