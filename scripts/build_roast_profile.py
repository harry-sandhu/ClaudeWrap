#!/usr/bin/env python3
"""Derive a roastProfile.projects fragment from a local Relict index.

Reads tools/relict/data/relict.db (read-only, stdlib sqlite3 only -- this
script does not import Relict's own Python package, to keep this project's
MIT license and Relict's own PolyForm Noncommercial license on separate
sides of the submodule boundary).

Classification, in order of confidence:
  1. "shipped"   -- Relict's `deployments` table has a GitHub/Vercel match
                    for this project (only present if the user already ran
                    `relict deploys` themselves; this script never runs it).
  2. "ongoing"   -- no deploy match, but some file under the project was
                    modified within --stale-days (default 90).
  3. "abandoned" -- no deploy match, and nothing touched in --stale-days.

This is a heuristic, not a verified fact for (2)/(3) -- the output JSON
says so explicitly in a "confidence" field, matching this project's
never-fabricate-a-stat rule (see docs/PRODUCT_PLAN.md).
"""

import argparse
import json
import sqlite3
import sys
import time
from pathlib import Path

DEFAULT_EXCLUDE_SUBSTRINGS = [
    "/node_modules/",
    "/.venv/",
    "/venv/",
    "/go/pkg/mod/",
    "/.cargo/registry/",
    "/site-packages/",
    "/dist-packages/",
    "/vendor/",
    "/.git/",
]


def is_vendored(path: str, extra_excludes: list[str]) -> bool:
    return any(s in path for s in DEFAULT_EXCLUDE_SUBSTRINGS + extra_excludes)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--db",
        default=str(Path(__file__).resolve().parent.parent / "tools/relict/data/relict.db"),
        help="Path to Relict's SQLite database.",
    )
    parser.add_argument(
        "--root",
        action="append",
        default=[],
        help="Only consider projects whose path starts with this prefix. "
        "Repeatable. Defaults to no filter (all indexed projects).",
    )
    parser.add_argument(
        "--exclude",
        action="append",
        default=[],
        help="Extra substrings to exclude from project paths (e.g. a cache dir).",
    )
    parser.add_argument(
        "--stale-days",
        type=int,
        default=90,
        help="A project with no file activity in this many days counts as abandoned.",
    )
    parser.add_argument(
        "--max-examples",
        type=int,
        default=8,
        help="Max abandoned-project names to include as examples.",
    )
    parser.add_argument(
        "--out",
        help="Write JSON to this file instead of stdout.",
    )
    args = parser.parse_args()

    db_path = Path(args.db)
    if not db_path.exists():
        print(
            f"error: no database at {db_path}. Run `relict scan` in tools/relict first.",
            file=sys.stderr,
        )
        return 1

    con = sqlite3.connect(str(db_path))
    cur = con.cursor()

    cur.execute("SELECT COUNT(*) FROM deployments")
    deploys_ran = cur.fetchone()[0] > 0

    cur.execute("SELECT path, name FROM records WHERE record_type = 'project'")
    projects = cur.fetchall()

    now = time.time()
    stale_cutoff = now - args.stale_days * 86400

    shipped = 0
    ongoing = 0
    abandoned = 0
    abandoned_examples: list[str] = []

    for path, name in projects:
        if is_vendored(path, args.exclude):
            continue
        if args.root and not any(path.startswith(r) for r in args.root):
            continue

        is_shipped = False
        if deploys_ran:
            cur.execute(
                "SELECT 1 FROM deployments WHERE matched_record_path = ? LIMIT 1",
                (path,),
            )
            is_shipped = cur.fetchone() is not None

        if is_shipped:
            shipped += 1
            continue

        cur.execute(
            "SELECT MAX(mtime) FROM records WHERE project_root = ? AND mtime IS NOT NULL",
            (path,),
        )
        row = cur.fetchone()
        last_activity = row[0] if row else None

        if last_activity is not None and last_activity >= stale_cutoff:
            ongoing += 1
        else:
            abandoned += 1
            if len(abandoned_examples) < args.max_examples:
                abandoned_examples.append(name or Path(path).name)

    result = {
        "projects": {
            "shipped": shipped,
            "ongoing": ongoing,
            "abandoned": abandoned,
            "abandonedExamples": abandoned_examples,
        },
        "confidence": "high" if deploys_ran else "estimated",
        "notes": (
            "Shipped count is verified against live GitHub/Vercel data from `relict deploys`."
            if deploys_ran
            else "`relict deploys` was never run, so 'shipped' is unknown and everything is "
            f"split only into ongoing (touched in the last {args.stale_days} days) vs. "
            "abandoned (not), which is a weaker signal than a real deploy check."
        ),
    }

    output = json.dumps(result, indent=2)
    if args.out:
        Path(args.out).write_text(output + "\n")
    else:
        print(output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
