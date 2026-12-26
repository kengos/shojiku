"""Which file of a template holds its definitions, and whether it must be there.

A calculation over the configured value: nothing here touches the file system
(:mod:`shojiku.template_root` reads the file). A name nobody set is
``definitions.yml``, which a template may leave out. A name somebody set is
required, ``definitions.yml`` included: a misspelled name that read as "no
definitions" would silently switch off the checks they exist for.

An unusable name raises :class:`~shojiku.errors.UsageError`, unlike an unusable
template name. A template name arrives with a request; this one is the
application's own setting, and is best reported where the client is built.
"""

from __future__ import annotations

from shojiku import name_rules
from shojiku.errors import UsageError, bounded

DEFAULT_NAME = "definitions.yml"

# What counts as blank: ASCII whitespace and the ideographic space. A list of its
# own because each language's trim removes a different set, and a name has to be
# usable, or not, in all seven SDKs alike.
BLANKS = " \t\n\v\f\r\u3000"


class DefinitionsFile:
    """The ``name`` of the definitions file, and whether it is ``required``."""

    def __init__(self, configured: object = None) -> None:
        """``configured`` is the setting as given, None when nobody gave one."""
        self.name: str = DEFAULT_NAME if configured is None else self._checked(configured)
        self.required: bool = configured is not None

    @staticmethod
    def _checked(name: object) -> str:
        if not isinstance(name, str):
            raise UsageError(f"a definitions file name must be a str; got {type(name).__name__}")
        if not name.strip(BLANKS):
            raise UsageError("a definitions file name must not be empty")

        refusal = name_rules.refusal(name) or DefinitionsFile._nothing_left(name)
        if refusal:
            raise UsageError(f"`{bounded(name)}` is not a definitions file name: {refusal}")
        return name

    @staticmethod
    def _nothing_left(name: str) -> str | None:
        """``.`` and ``..`` name directories, and Windows drops trailing dots
        and spaces, so a name made of nothing else names no file."""
        if name.strip("." + BLANKS):
            return None
        return "nothing is left of it once trailing dots and spaces are removed"
