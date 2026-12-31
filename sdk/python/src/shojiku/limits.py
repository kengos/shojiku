"""The ``limits`` setting, as the options document a render hands the engine.

A calculation over the configured value. The keys and the ranges are the
engine's: it knows which limits it has, and its message for a wrong one is what
the application sees, at the first render. The only thing done to a key here is
its spelling, ``max_pages`` to ``maxPages``.
"""

from __future__ import annotations

import json
import re
from collections.abc import Mapping
from typing import Any

from shojiku.errors import UsageError


def options(configured: object) -> bytes | None:
    """The options document, or None when nothing is set.

    Written once, when the client is built, so a mapping changed afterwards
    changes no client.
    """
    if configured is None:
        return None
    if not isinstance(configured, Mapping):
        raise UsageError(f"`limits` must be a mapping; got {type(configured).__name__}")
    if not configured:
        return None

    try:
        return _document(configured).encode("utf-8")
    except (TypeError, ValueError) as error:
        raise UsageError(f"`limits` could not be serialized as UTF-8 JSON: {error}") from error


def _document(limits: Mapping[Any, Any]) -> str:
    """Written pair by pair rather than through a second dict.

    ``max_pages`` and ``maxPages`` are one limit given twice, which the engine
    refuses and a dict would hide.
    """
    pairs = (f"{_json(_camelize(str(key)))}:{_json(value)}" for key, value in limits.items())
    return f'{{"limits":{{{",".join(pairs)}}}}}'


def _json(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, allow_nan=False)


def _camelize(key: str) -> str:
    return re.sub("_([a-z0-9])", lambda found: found[1].upper(), key)
