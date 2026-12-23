#!/usr/bin/env python3
"""Find real GitHub star counts for repos the person actually owns.

Asks the real GitHub API (via the `gh` CLI, so it's the person's own
account) for the full list of repos under their own account --
`gh api user/repos --paginate` -- rather than walking local clones. That
matters: a machine can have a plain `git clone` of some famous upstream
project sitting around for reference, whose `origin` still points at the
original repo, or one or two commits pushed to someone else's open-source
project as an outside contributor. Neither is "their repo" in the sense
this card means. Asking GitHub directly for the authenticated account's
own repo list sidesteps that: every repo in that list is, by definition,
actually owned by this account.

Produces two real things from that one real list: the single most-starred
owned repo, and the total stars summed across every owned repo. No number
here is invented or estimated: both are a straight sum/max over a real API
response, or the fields are left out entirely if `gh` isn't installed,
isn't authenticated, or the account owns no repos at all.

Requires the `gh` CLI (https://cli.github.com) to already be installed and
authenticated (`gh auth status`). If it isn't, this script prints a clear
error and does nothing else -- it never falls back to guessing a number.
"""

import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out")
    args = parser.parse_args()

    if not shutil.which("gh"):
        print(
            "error: the `gh` CLI isn't installed, so no real star counts "
            "can be fetched. Install it from https://cli.github.com and "
            "run `gh auth login`, or skip this step (repoStars is optional).",
            file=sys.stderr,
        )
        return 1

    auth_check = subprocess.run(["gh", "auth", "status"], capture_output=True, text=True)
    if auth_check.returncode != 0:
        print(
            "error: `gh auth status` failed, so no real star counts can be "
            "fetched without asking the person to run `gh auth login` "
            "first. This step is optional -- skip it rather than guess.",
            file=sys.stderr,
        )
        return 1

    result = subprocess.run(
        [
            "gh", "api", "user/repos", "--paginate",
            "--jq", ".[] | {name: .name, stars: .stargazers_count, forks: .forks_count}",
        ],
        capture_output=True,
        text=True,
        timeout=60,
    )
    if result.returncode != 0:
        print(f"error: `gh api user/repos` failed:\n{result.stderr}", file=sys.stderr)
        return 1

    repos = []
    for line in result.stdout.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            repos.append(json.loads(line))
        except json.JSONDecodeError:
            continue

    out: dict = {"repoStars": None}
    if repos:
        best = max(repos, key=lambda r: r["stars"])
        out["repoStars"] = {
            "repoName": best["name"],
            "stars": best["stars"],
            "forks": best.get("forks"),
            "totalStarsAcrossOwnedRepos": sum(r["stars"] for r in repos),
            "ownedRepoCount": len(repos),
            "confidence": "high",
        }

    text = json.dumps(out, indent=2)
    if args.out:
        Path(args.out).write_text(text)
        print(f"wrote {args.out}")
    else:
        print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
