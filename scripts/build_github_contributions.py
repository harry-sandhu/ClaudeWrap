#!/usr/bin/env python3
"""Fetch the person's real GitHub contribution count for the year.

Calls GitHub's own GraphQL API (via the `gh` CLI, so it's the person's own
authenticated account) for `contributionsCollection.contributionCalendar.
totalContributions` across the target year. This is GitHub's own first-
party number -- the same one shown on their public contribution graph --
not an estimate derived from local git history, so it also counts
contributions GitHub credits them for on repos that were never cloned to
this machine (reviews, issues, commits to other people's repos, etc.).

Requires the `gh` CLI (https://cli.github.com) to already be installed and
authenticated (`gh auth status`). If it isn't, or the query fails for any
reason, this script prints a clear error and writes nothing -- it never
falls back to guessing a number.
"""

import argparse
import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

QUERY = """
query($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    contributionsCollection(from: $from, to: $to) {
      contributionCalendar {
        totalContributions
      }
    }
  }
}
"""


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--year", type=int, default=time.localtime().tm_year)
    parser.add_argument("--out")
    args = parser.parse_args()

    if not shutil.which("gh"):
        print(
            "error: the `gh` CLI isn't installed, so no real contribution "
            "count can be fetched. Install it from https://cli.github.com "
            "and run `gh auth login`, or skip this step (it's optional).",
            file=sys.stderr,
        )
        return 1

    auth_check = subprocess.run(["gh", "auth", "status"], capture_output=True, text=True)
    if auth_check.returncode != 0:
        print(
            "error: `gh auth status` failed, so no real contribution count "
            "can be fetched without asking the person to run `gh auth "
            "login` first. This step is optional -- skip it rather than "
            "guess.",
            file=sys.stderr,
        )
        return 1

    login_result = subprocess.run(["gh", "api", "user", "--jq", ".login"], capture_output=True, text=True, timeout=20)
    login = login_result.stdout.strip()
    if login_result.returncode != 0 or not login:
        print("error: couldn't determine the authenticated GitHub account (`gh api user` failed).", file=sys.stderr)
        return 1

    result = subprocess.run(
        [
            "gh", "api", "graphql",
            "-f", f"query={QUERY}",
            "-f", f"login={login}",
            "-f", f"from={args.year}-01-01T00:00:00Z",
            "-f", f"to={args.year}-12-31T23:59:59Z",
        ],
        capture_output=True,
        text=True,
        timeout=30,
    )
    if result.returncode != 0:
        print(f"error: the GraphQL query failed:\n{result.stderr}", file=sys.stderr)
        return 1

    try:
        data = json.loads(result.stdout)
        total = data["data"]["user"]["contributionsCollection"]["contributionCalendar"]["totalContributions"]
    except (json.JSONDecodeError, KeyError, TypeError):
        print(f"error: unexpected GraphQL response shape:\n{result.stdout}", file=sys.stderr)
        return 1

    out = {"githubActivity": {"contributionsThisYear": total, "confidence": "high"}}
    text = json.dumps(out, indent=2)
    if args.out:
        Path(args.out).write_text(text)
        print(f"wrote {args.out}")
    else:
        print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
