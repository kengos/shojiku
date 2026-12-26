"""Resolving a template NAME to the sources behind it.

A name is an identifier, never a path. A bundle format will take this lookup
over later, so nothing outside this class may assume a directory is how names
resolve — callers ask for ``"receipt_ja"`` and get sources back.

What a name may look like is :mod:`shojiku.name_rules`, the same on every
platform. Which file holds the definitions, and whether it may be missing, is
:mod:`shojiku.definitions_file`.
"""

from __future__ import annotations

from pathlib import Path

from shojiku import name_rules
from shojiku.definitions_file import DefinitionsFile
from shojiku.errors import UsageError, bounded
from shojiku.sources import Sources

TEMPLATE_FILE = "templates.yml"

# What is said of a file that is not inside the root: the ``kind`` and the
# message, by which file it is.
_TEMPLATE_ESCAPES = ("template_escapes_root", "the template resolves outside the template root")
_DEFINITIONS_ESCAPES = (
    "definitions_escapes_root",
    "the definitions file resolves outside the template root",
)


class RejectedError(Exception):
    """A refused name or an unreadable file.

    Rejection is an exception INSIDE this class and a failed result outside it —
    a hostile template name is a fact about the request, not a bug in the
    calling program.
    """

    def __init__(self, kind: str, message: str, cause_message: str | None = None) -> None:
        self.kind = kind
        self.cause_message = cause_message
        super().__init__(message)


class TemplateRoot:
    """One configured root, and the only thing that turns names into sources."""

    def __init__(self, path: str, definitions_file: DefinitionsFile | None = None) -> None:
        self.path = path
        self._definitions_file = definitions_file or DefinitionsFile()

    def resolve(self, name: str) -> Sources:
        """Resolve ``name``, or raise :class:`RejectedError` naming why it will not.

        The root is followed once, and everything after is about the directory it
        led to: a root that is a link can be switched to another directory while a
        template is being read, and a second look would call the first one outside.
        """
        self._identifier(name)
        self._reject(name)
        root, directory = self._located(name)
        return Sources(
            template=self._template(root, directory / TEMPLATE_FILE),
            definitions=self._definitions(root, directory / self._definitions_file.name),
            assets_dir=str(directory),
        )

    @staticmethod
    def _identifier(name: object) -> None:
        """A name is an IDENTIFIER, so anything that is not a string is a bug.

        A bug in the calling program rather than a hostile request — and it has
        to be caught here, because a non-string otherwise dies deep inside
        ``pathlib`` with a ``TypeError`` from a method the caller never called.

        A BLANK string is the other case and stays a refused request: it can
        arrive straight from a form field.
        """
        if isinstance(name, str):
            return

        raise UsageError(
            f"a template name must be a str; got {type(name).__name__}. "
            "Sources you already hold go to `generate_source`."
        )

    @staticmethod
    def _reject(name: str) -> None:
        if not name.strip():
            raise RejectedError("template_name", "a template name must not be empty")

        explanation = name_rules.refusal(name)
        if explanation:
            raise RejectedError(
                "template_name", f"`{bounded(name)}` is not a template name: {explanation}"
            )

    def _located(self, name: str) -> tuple[Path, Path]:
        """The real root, and the real directory of the template in it."""
        try:
            root = Path(self.path).resolve(strict=True)
            directory = self._inside(root, root / name, _TEMPLATE_ESCAPES)
            # The request to the engine is JSON in UTF-8, and names this directory.
            str(directory).encode("utf-8")
            return root, directory
        # RuntimeError is how Python before 3.13 reports a link that never ends,
        # and ValueError a name the file system cannot spell.
        except (OSError, RuntimeError, ValueError) as error:
            raise RejectedError(
                "template_not_found", "no template by that name", cause_message=str(error)
            ) from error

    @staticmethod
    def _inside(root: Path, path: Path, refusal: tuple[str, str]) -> Path:
        """The check a name-shape rule cannot make.

        After following whatever the filesystem has there, is the answer still
        inside the root? A symlink is what this exists for — it passes every name
        rule and still points out.

        The real path when it is inside, and the caller's refusal when it is not.
        Every file is opened through the path this answers, so what was checked is
        what is read. A path that cannot be followed at all raises, which each
        caller names.

        ``strict=True`` matters: unlike ruby's ``File.realpath``, a plain
        ``resolve()`` in Python does NOT raise for a path that is not there, so a
        missing template would canonicalize happily and fall through to a
        confusing read error.
        """
        real = path.resolve(strict=True)
        if real == root or root in real.parents:
            return real
        raise RejectedError(*refusal)

    def _template(self, root: Path, path: Path) -> str:
        try:
            real = self._inside(root, path, _TEMPLATE_ESCAPES)
        except (OSError, RuntimeError) as error:
            raise self._unreadable_template(error) from error
        return self._read(real)

    def _definitions(self, root: Path, path: Path) -> str | None:
        if self._definitions_file.required:
            return self._required(root, path)
        return self._optional(root, path)

    def _optional(self, root: Path, path: Path) -> str | None:
        """The ``definitions.yml`` of a root nobody named a file for.

        What is not there, or leads to nothing, is a template without definitions.
        """
        try:
            real = self._inside(root, path, _DEFINITIONS_ESCAPES)
        except (OSError, RuntimeError):
            return None
        return self._read(real) if real.is_file() else None

    def _required(self, root: Path, path: Path) -> str:
        """A definitions file the application named."""
        try:
            real = self._inside(root, path, _DEFINITIONS_ESCAPES)
            # Asked before opening: opening a FIFO blocks until something writes to it.
            if not real.is_file():
                raise self._unreadable_definitions("the file is not a regular file")
            # Decoded strictly, and the same way an unnamed file is read.
            return real.read_text(encoding="utf-8")
        except UnicodeDecodeError as error:
            raise self._unreadable_definitions("the file is not valid UTF-8") from error
        # The same two as for a template name.
        except (OSError, RuntimeError, ValueError) as error:
            raise self._unreadable_definitions(str(error)) from error

    def _unreadable_definitions(self, reason: str) -> RejectedError:
        return RejectedError(
            "definitions_unreadable",
            f"the definitions file `{bounded(self._definitions_file.name)}` could not be read",
            cause_message=reason,
        )

    @staticmethod
    def _read(real: Path) -> str:
        try:
            return real.read_text(encoding="utf-8")
        except OSError as error:
            raise TemplateRoot._unreadable_template(error) from error

    @staticmethod
    def _unreadable_template(error: Exception) -> RejectedError:
        return RejectedError(
            "template_unreadable", "the template could not be read", cause_message=str(error)
        )
