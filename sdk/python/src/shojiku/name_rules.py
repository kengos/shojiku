"""Which names are one plain file-system segment on EVERY platform.

A calculation and nothing else: a name goes in, and the explanation of why it
is refused — or None — comes out. What a refusal MEANS belongs to the caller,
and so does the check for a blank name.

**The rules are the union across platforms, not the host's.** Windows is a
first-class target (it is what the .NET SDK's market runs on), so a backslash
is a separator, ``C:name`` is drive-relative, ``\\\\host\\share`` is a UNC path and
``CON``/``NUL`` are reserved devices — every one of them refused on EVERY
platform. A name that is valid on one machine is valid on all of them, which is
the only way the same application deploys to both.
"""

from __future__ import annotations

import re

# Reserved DOS device names. Windows resolves these no matter what directory you
# are in and no matter what extension you append.
DEVICES = frozenset(
    ["CON", "PRN", "AUX", "NUL"]
    + [f"COM{n}" for n in range(1, 10)]
    + [f"LPT{n}" for n in range(1, 10)]
)

# A name is ONE segment. Refusing both separators outright subsumes traversal,
# absolute paths and nested lookups in a single rule — the simplest thing six
# other SDKs can mirror without drifting.
SEPARATORS = re.compile(r"[/\\]")
DRIVE_RELATIVE = re.compile(r"\A[A-Za-z]:")
CONTROL = re.compile(r"[\x00-\x1f\x7f]")
TRAILING_DOTS_AND_SPACES = re.compile(r"[.\s]+\Z")


def _is_separator(name: str) -> bool:
    return SEPARATORS.search(name) is not None


def _is_control(name: str) -> bool:
    return CONTROL.search(name) is not None


def _is_drive_relative(name: str) -> bool:
    return DRIVE_RELATIVE.match(name) is not None


def _is_device(name: str) -> bool:
    """Trailing dots and spaces are STRIPPED by Windows before it resolves a name.

    So ``CON.`` and ``"CON "`` are the CON device just as ``CON`` is. Without
    that strip they slip past this rule and are refused later, by containment —
    still refused, but with a message about a missing template rather than about
    a reserved name.
    """
    stem = TRAILING_DOTS_AND_SPACES.sub("", name.split(".")[0])
    return stem.upper() in DEVICES


# Each rule, and what a caller is told when it fires.
RULES: tuple[tuple[str, str], ...] = (
    (
        "separator",
        "a name is one segment, so `/` and `\\` are never part of it "
        "(which is also what makes `..` traversal impossible)",
    ),
    ("control", "it contains a control character"),
    (
        "drive_relative",
        "it is drive-relative, which Windows resolves against that drive's current directory",
    ),
    ("device", "it is a reserved device name on Windows"),
)

_PREDICATES = {
    "separator": _is_separator,
    "control": _is_control,
    "drive_relative": _is_drive_relative,
    "device": _is_device,
}


def refusal(name: str) -> str | None:
    """Why ``name`` is refused, or None when no rule refuses it."""
    for rule, explanation in RULES:
        if _PREDICATES[rule](name):
            return explanation
    return None
