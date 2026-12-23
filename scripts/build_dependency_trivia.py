#!/usr/bin/env python3
"""Find one real "did you know" fact about a package this person actually
depends on, using real download-count data from the npm registry.

Walks the person's real repos (reusing build_git_activity's finder),
reads their real package.json files (dependencies + devDependencies only
-- no guessing at what they use), and for each unique real package name
calls npm's own public download-stats API
(https://api.npmjs.org/downloads/point/last-year/<package>), which needs
no auth and returns a real measured download count for the last 365 days.
Keeps whichever real dependency has the highest real download count.

No number here is invented: it is either a real API response for a
package that's genuinely named in one of their own manifest files, or the
field is left out entirely (no package.json found, or every lookup
failed/timed out).

This only covers npm (JavaScript/TypeScript) for now. PyPI and crates.io
have similar public stats endpoints and would extend this the same way,
but aren't wired up yet.
"""

import argparse
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

from build_git_activity import find_repos

MAX_PACKAGES_TO_CHECK = 40


def real_dependency_names(roots: list[str], max_depth: int) -> list[str]:
    names: set[str] = set()
    for repo in find_repos(roots, max_depth):
        pkg_path = repo / "package.json"
        if not pkg_path.is_file():
            continue
        try:
            data = json.loads(pkg_path.read_text())
        except (json.JSONDecodeError, OSError):
            continue
        for section in ("dependencies", "devDependencies"):
            for name in (data.get(section) or {}):
                if isinstance(name, str) and name:
                    names.add(name)
    return sorted(names)


def fetch_downloads(package: str) -> int | None:
    url = f"https://api.npmjs.org/downloads/point/last-year/{package}"
    try:
        with urllib.request.urlopen(url, timeout=10) as resp:
            data = json.loads(resp.read())
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        return None
    downloads = data.get("downloads")
    return downloads if isinstance(downloads, int) else None


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", action="append", default=[], help="Repeatable. Default: $HOME.")
    parser.add_argument("--max-depth", type=int, default=6)
    parser.add_argument("--out")
    args = parser.parse_args()

    roots = args.root or [str(Path.home())]
    names = real_dependency_names(roots, args.max_depth)
    if not names:
        print("error: no real package.json dependencies found under the given root(s).", file=sys.stderr)
        return 1

    best: dict | None = None
    for name in names[:MAX_PACKAGES_TO_CHECK]:
        downloads = fetch_downloads(name)
        if downloads is None:
            continue
        if best is None or downloads > best["downloads"]:
            best = {"packageName": name, "downloads": downloads}

    out: dict = {"dependencyTrivia": None}
    if best:
        out["dependencyTrivia"] = {
            "packageName": best["packageName"],
            "ecosystem": "npm",
            "downloads": best["downloads"],
            "period": "last 12 months",
            "source": "npm registry download-stats API",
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
