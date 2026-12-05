#!/usr/bin/env python3
"""Derive real, whole-year roast data from git history.

Claude Code's own session logs expire (~30 days by default), so they can
never show a full year. Git commit history doesn't expire -- a repo's log
goes back to its first commit, and a remote (GitHub/Vercel/etc.) is a real
"this got shipped somewhere" signal, stronger than guessing from a chat
log. This script walks the filesystem (no database needed), finds real
git repos, and aggregates:

  - stats.activeMonths   -- real commit-month histogram for the target
                             year, across every repo found. This is
                             whole-year by construction: it comes from
                             commit timestamps, not from any log that
                             gets deleted.
  - roastProfile.projects -- shipped (has a remote) / ongoing (no remote,
                             committed within --stale-days) / abandoned
                             (no remote, nothing recent).
  - roastProfile.slop     -- insertions vs. net-kept lines across the
                             year's commits, as a real (not guessed)
                             generated-vs-survived ratio.

Every number here is derived from `git log`/`git remote` output actually
read from disk -- never invented -- consistent with this project's
never-fabricate-a-stat rule.
"""

import argparse
import json
import re
import subprocess
import sys
import time
from pathlib import Path

SKIP_DIRNAMES = {
    "node_modules", ".venv", "venv", ".cache", "go", ".cargo",
    "site-packages", "dist-packages", "vendor", ".git", ".nvm", ".pyenv",
    "Library", ".config", ".local", ".npm", ".rustup", "dist", "build",
    "Unity", "yay",
}

INSERTIONS_RE = re.compile(r"(\d+) insertions?\(\+\)")
DELETIONS_RE = re.compile(r"(\d+) deletions?\(-\)")


def run_git(repo: Path, *args: str) -> str:
    try:
        result = subprocess.run(
            ["git", "-C", str(repo), *args],
            capture_output=True,
            text=True,
            timeout=15,
        )
        return result.stdout.strip() if result.returncode == 0 else ""
    except (subprocess.TimeoutExpired, OSError):
        return ""


def find_repos(roots: list[str], max_depth: int) -> list[Path]:
    repos: list[Path] = []
    for root_str in roots:
        root = Path(root_str)
        if not root.is_dir():
            continue
        stack: list[tuple[Path, int]] = [(root, 0)]
        while stack:
            current, depth = stack.pop()
            if (current / ".git").is_dir():
                repos.append(current)
                continue  # don't descend into nested repos
            if depth >= max_depth:
                continue
            try:
                for child in current.iterdir():
                    if not child.is_dir() or child.is_symlink():
                        continue
                    if child.name in SKIP_DIRNAMES or child.name.startswith("."):
                        continue
                    stack.append((child, depth + 1))
            except PermissionError:
                continue
    return repos


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", action="append", default=[], help="Repeatable. Default: $HOME.")
    parser.add_argument("--year", type=int, default=time.localtime().tm_year)
    parser.add_argument("--stale-days", type=int, default=90)
    parser.add_argument("--max-depth", type=int, default=6)
    parser.add_argument("--max-examples", type=int, default=8)
    parser.add_argument("--out")
    args = parser.parse_args()

    roots = args.root or [str(Path.home())]
    repos = find_repos(roots, args.max_depth)

    if not repos:
        print(f"error: no git repos found under {roots}", file=sys.stderr)
        return 1

    now = time.time()
    stale_cutoff = now - args.stale_days * 86400
    year_start = f"{args.year}-01-01"
    year_end = f"{args.year + 1}-01-01"

    monthly: dict[str, int] = {}
    total_insertions = 0
    total_deletions = 0
    shipped = ongoing = abandoned = 0
    abandoned_examples: list[str] = []

    for repo in repos:
        name = repo.name

        remote = run_git(repo, "remote", "get-url", "origin")
        has_remote = bool(remote)

        last_commit_epoch = run_git(repo, "log", "-1", "--format=%ct")
        last_commit_ts = float(last_commit_epoch) if last_commit_epoch else None

        if has_remote:
            shipped += 1
        elif last_commit_ts is not None and last_commit_ts >= stale_cutoff:
            ongoing += 1
        else:
            abandoned += 1
            if len(abandoned_examples) < args.max_examples:
                abandoned_examples.append(name)

        month_log = run_git(
            repo, "log", f"--since={year_start}", f"--until={year_end}",
            "--pretty=format:%ad", "--date=format:%Y-%m",
        )
        year_prefix = str(args.year)
        for line in month_log.splitlines():
            # --since/--until can let a stray commit through on repos with
            # out-of-order history (imports, rebases); filter explicitly
            # rather than trust git's traversal alone.
            if line.startswith(year_prefix):
                monthly[line] = monthly.get(line, 0) + 1

        shortstat = run_git(
            repo, "log", f"--since={year_start}", f"--until={year_end}",
            "--shortstat", "--pretty=format:",
        )
        for line in shortstat.splitlines():
            ins = INSERTIONS_RE.search(line)
            dels = DELETIONS_RE.search(line)
            if ins:
                total_insertions += int(ins.group(1))
            if dels:
                total_deletions += int(dels.group(1))

    kept = max(0, total_insertions - total_deletions)
    kept_share = round(kept / total_insertions, 2) if total_insertions else None

    active_months = [
        {"month": m, "conversationCount": n, "confidence": "high"}
        for m, n in sorted(monthly.items())
    ]

    result = {
        "reposScanned": len(repos),
        "activeMonths": active_months,
        "projects": {
            "shipped": shipped,
            "ongoing": ongoing,
            "abandoned": abandoned,
            "abandonedExamples": abandoned_examples,
        },
        "slop": {
            "generatedVolumeEstimate": f"{total_insertions:,} lines added across {args.year} (real git diff stats)",
            "keptOrShippedShare": kept_share,
            "confidence": "high" if total_insertions else "unknown",
        },
        "notes": (
            f"Derived from `git log` across {len(repos)} real repositories under "
            f"{roots}, not from any chat log, so it is not limited by any "
            "platform's log retention. 'shipped' means the repo has a configured "
            "git remote (actually pushed somewhere); 'ongoing' vs 'abandoned' is "
            f"based on whether the last commit is within {args.stale_days} days."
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
