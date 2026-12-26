"""How the checks of the workflow files read one, shared by
check-publish-workflow.py and check-ci-summary.py."""

import pathlib
import sys

try:
    import yaml
except ImportError:
    sys.exit(
        f"{pathlib.Path(sys.argv[0]).stem}: PyYAML is required (workflows are YAML).\n"
        "Fix: python3 -m pip install --user pyyaml"
    )


def parse(content):
    """The mapping in `content` ({} when it holds something else), or None when
    it is not YAML.

    BaseLoader keeps every scalar as the text in the file, so an empty value is
    "". The default loader turns the key `on` into True and raises a ValueError
    for a date that does not exist.
    """
    try:
        workflow = yaml.load(content, Loader=yaml.BaseLoader)
    except yaml.YAMLError:
        return None
    return workflow if isinstance(workflow, dict) else {}
