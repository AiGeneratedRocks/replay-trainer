#!/usr/bin/env python3
"""Rebuild docs/data/index.json from the files on disk (no downloads)."""
import sys; sys.argv = ["fetch.py", "--only", "__none__"]
exec(open(__file__.replace("tools_index.py", "fetch.py")).read())
