#!/usr/bin/env python3
"""Derive real, whole-year roast data from git history.

Claude Code's own session logs expire (~30 days by default), so they can
never show a full year. Git commit history doesn't expire -- a repo's log
goes back to its first commit, and a remote (GitHub/Vercel/etc.) is a real
"this got shipped somewhere" signal, stronger than guessing from a chat
log. This script walks the filesystem (no database needed), finds real
git repos, and aggregates:

  - stats.activeMonths        -- real commit-month histogram for the
                                  target year, across every repo found.
  - stats.activityPatterns    -- commit-hour histogram, midnight/weekend
                                  commit share, longest active-day streak,
                                  busiest day/month, avg commits/active day.
  - stats.commitAnalysis      -- biggest single commit, largest single
                                  addition/deletion, top message words and
                                  prefixes, first/last commit of the year,
                                  merge-commit count, active-repo count.
  - insights.personalityArchetype -- a deterministic, combinatorial
                                  archetype name (1-3 words, composed from
                                  independently-scored word banks -- see
                                  score_archetypes()) instead of an AI
                                  picking one by feel.
  - roastProfile.projects     -- shipped (has a remote) / ongoing (no
                                  remote, committed within --stale-days) /
                                  abandoned (no remote, nothing recent).
  - roastProfile.slop         -- insertions vs. net-kept lines across the
                                  year's commits, as a real (not guessed)
                                  generated-vs-survived ratio.

Every number here is derived from `git log`/`git remote` output actually
read from disk -- never invented -- consistent with this project's
never-fabricate-a-stat rule. See docs/DATA_SOURCES.md for the full
accounting of what each field is and isn't evidence of.
"""

import argparse
import json
import re
import subprocess
import sys
import time
from collections import Counter
from pathlib import Path

SKIP_DIRNAMES = {
    "node_modules", ".venv", "venv", ".cache", "go", ".cargo",
    "site-packages", "dist-packages", "vendor", ".git", ".nvm", ".pyenv",
    "Library", ".config", ".local", ".npm", ".rustup", "dist", "build",
    "Unity", "yay",
}

INSERTIONS_RE = re.compile(r"(\d+) insertions?\(\+\)")
DELETIONS_RE = re.compile(r"(\d+) deletions?\(-\)")
WORD_RE = re.compile(r"[a-zA-Z][a-zA-Z0-9'_-]{2,}")
RECORD_SEP = "\x1e"
FIELD_SEP = "\x1f"

STOPWORDS = {
    "the", "and", "for", "with", "this", "that", "from", "into", "when",
    "then", "than", "also", "just", "now", "more", "some", "its", "not",
    "add", "added", "adds", "update", "updated", "updates", "use", "uses",
    "using", "make", "makes", "made", "new",
}
FIX_WORDS = {"fix", "fixes", "fixed", "bug", "bugfix", "hotfix", "patch"}
REFACTOR_WORDS = {
    "refactor", "refactored", "refactoring", "cleanup", "clean", "polish",
    "polished", "optimize", "optimized", "optimization", "simplify",
    "simplified",
}
INFRA_WORDS = {
    "deploy", "deployment", "ci", "cd", "docker", "infra",
    "infrastructure", "config", "configuration", "pipeline", "build",
    "release", "k8s", "kubernetes", "terraform",
}
NIGHT_HOURS = {0, 1, 2, 3, 4, 5, 22, 23}
WEEKEND_DAYS = {0, 6}  # git --date=format %w: 0=Sunday .. 6=Saturday


def run_git(repo: Path, *args: str) -> str:
    try:
        result = subprocess.run(
            ["git", "-C", str(repo), *args],
            capture_output=True,
            text=True,
            timeout=20,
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


def parse_commits(repo: Path, year_start: str, year_end: str, author_flags: list[str]) -> list[dict]:
    """One git-log call per repo: date/hour/weekday, parents, subject, and
    the shortstat line that follows each commit header."""
    raw = run_git(
        repo,
        "log",
        f"--since={year_start}",
        f"--until={year_end}",
        "--date=format:%Y-%m-%d %H %w",
        f"--pretty=format:{RECORD_SEP}%ad{FIELD_SEP}%P{FIELD_SEP}%s",
        "--shortstat",
        *author_flags,
    )
    if not raw:
        return []
    commits = []
    for chunk in raw.split(RECORD_SEP):
        chunk = chunk.strip()
        if not chunk:
            continue
        lines = chunk.splitlines()
        header = lines[0]
        parts = header.split(FIELD_SEP)
        if len(parts) != 3:
            continue
        date_hour_weekday, parents, subject = parts
        try:
            date_str, hour_str, weekday_str = date_hour_weekday.split(" ")
            hour = int(hour_str)
            weekday = int(weekday_str)
        except ValueError:
            continue
        if not date_str.startswith(year_start[:4]):
            continue  # --since/--until can let a stray commit through
        insertions = deletions = 0
        for line in lines[1:]:
            ins = INSERTIONS_RE.search(line)
            dels = DELETIONS_RE.search(line)
            if ins:
                insertions = int(ins.group(1))
            if dels:
                deletions = int(dels.group(1))
        commits.append({
            "repo": repo.name,
            "date": date_str,
            "hour": hour,
            "weekday": weekday,
            "is_merge": len(parents.split()) > 1,
            "subject": subject,
            "insertions": insertions,
            "deletions": deletions,
            "changed": insertions + deletions,
        })
    return commits


def longest_streak(dates: set[str]) -> int:
    if not dates:
        return 0
    from datetime import date as d

    parsed = sorted(d.fromisoformat(s) for s in dates)
    best = cur = 1
    for prev, nxt in zip(parsed, parsed[1:]):
        if (nxt - prev).days == 1:
            cur += 1
            best = max(best, cur)
        elif (nxt - prev).days > 1:
            cur = 1
    return best


def classify_words(subjects: list[str]) -> tuple[list[tuple[str, int]], list[tuple[str, int]], dict[str, int]]:
    word_counter: Counter[str] = Counter()
    prefix_counter: Counter[str] = Counter()
    category_counts = {"fix": 0, "refactor": 0, "infra": 0}
    for subject in subjects:
        words = [w.lower() for w in WORD_RE.findall(subject)]
        for w in words:
            if w not in STOPWORDS:
                word_counter[w] += 1
        if words:
            prefix_counter[words[0].rstrip(":")] += 1
        word_set = set(words)
        if word_set & FIX_WORDS:
            category_counts["fix"] += 1
        if word_set & REFACTOR_WORDS:
            category_counts["refactor"] += 1
        if word_set & INFRA_WORDS:
            category_counts["infra"] += 1
    return word_counter.most_common(10), prefix_counter.most_common(10), category_counts


def _clamp(x: float) -> float:
    return max(0.0, min(1.0, x))


# Combinatorial archetype naming: three independently-scored word banks
# (tempo/time modifier, behavior modifier, anchor noun) built from the same
# real git signals as before. The noun is always present; each modifier is
# only included if its best-scoring word actually clears a threshold -- so
# a thin year produces a one-word archetype ("Debugger"), a normal one
# produces two ("Midnight Debugger"), and a year with several strong
# signals produces three ("Midnight Firefighting Debugger"). With ~16
# words per slot this is thousands of possible combinations, every one of
# them traceable to a specific real number via the evidence string
# returned alongside it -- not a free-text AI guess.
#
# Each bank entry is (word, concept, score_fn(signals) -> 0..1, evidence_fn(signals) -> str).
# `concept` tags which underlying real-world signal the word is about
# (e.g. "burst", "night", "founder") -- used so a composed name never
# repeats itself ("Founding Founder", "Debugging Debugger": same signal,
# two words), even though two different concepts can score similarly.

_MODIFIER_BANK_1 = [
    ("Midnight", "night", lambda s: _clamp(s["midnight_share"] * 1.4),
     lambda s: f"{round(s['midnight_share'] * 100)}% of commits landed between 10pm and 6am"),
    ("Daybreak", "day", lambda s: _clamp((0.35 - s["midnight_share"]) * 1.8),
     lambda s: f"only {round(s['midnight_share'] * 100)}% of commits happened at night"),
    ("Weekend", "weekend", lambda s: _clamp(s["weekend_share"] * 1.6),
     lambda s: f"{round(s['weekend_share'] * 100)}% of commits happened on a weekend"),
    ("Dayshift", "weekday", lambda s: _clamp((0.22 - s["weekend_share"]) * 2.2),
     lambda s: f"only {round(s['weekend_share'] * 100)}% of commits happened on a weekend"),
    ("Relentless", "active", lambda s: _clamp(s["total_active_days"] / 300),
     lambda s: f"{s['total_active_days']} active days this year"),
    ("Sporadic", "sparse", lambda s: _clamp(1 - s["total_active_days"] / 120) if s["total_commits"] >= 10 else 0.0,
     lambda s: f"only {s['total_active_days']} active days spread across the year"),
    ("Feral", "burst", lambda s: _clamp(s["burst_ratio_norm"]),
     lambda s: f"busiest day had {s['busiest_day_commits']} commits vs. a {round(s['avg_commits_per_active_day'], 1)}/day average"),
    ("Clockwork", "steady", lambda s: _clamp((1 - s["burst_ratio_norm"]) * min(1, s["total_active_days"] / 200)),
     lambda s: f"steady pace across {s['total_active_days']} active days, no big bursts"),
    ("Nocturnal", "night", lambda s: _clamp((s["midnight_share"] - 0.3) * 2.5),
     lambda s: f"{round(s['midnight_share'] * 100)}% of commits were after 10pm"),
    ("Caffeinated", "burst", lambda s: _clamp(s["busiest_day_commits"] / 40),
     lambda s: f"{s['busiest_day_commits']} commits on the single busiest day"),
    ("Marathon", "streak", lambda s: _clamp(s["longest_streak_days"] / 30),
     lambda s: f"{s['longest_streak_days']}-day commit streak"),
    ("Scattered", "scattered", lambda s: _clamp(min(1, s["active_repo_count"] / 14) * (1 - s["top_project_share"])),
     lambda s: f"{s['active_repo_count']} repos touched, no single one dominant"),
    ("Obsessive", "focused", lambda s: _clamp(s["top_project_share"]),
     lambda s: f"top project is {round(s['top_project_share'] * 100)}% of this year's commits"),
    ("Hermit", "solo", lambda s: _clamp((4 - s["active_repo_count"]) / 4) if s["active_repo_count"] <= 4 else 0.0,
     lambda s: f"only {s['active_repo_count']} repos touched all year"),
    ("Chaotic", "chaotic", lambda s: _clamp((min(1, s["active_repo_count"] / 14) + s["abandoned_ratio"]) / 2),
     lambda s: f"{s['active_repo_count']} repos touched, {s['abandoned']} abandoned"),
    ("Loyal", "loyal", lambda s: _clamp(s["top_project_share"] * (1 - s["abandoned_ratio"])),
     lambda s: f"top project is {round(s['top_project_share'] * 100)}% of commits, little abandoned"),
]

_MODIFIER_BANK_2 = [
    ("Debugging", "debug", lambda s: _clamp(s["fix_share"] * 3),
     lambda s: f"{s['fix_commits']} of {s['total_commits']} commits mention fixing something"),
    ("Refactoring", "refactor", lambda s: _clamp(s["refactor_share"] * 4),
     lambda s: f"{s['refactor_commits']} of {s['total_commits']} commits were refactor/cleanup/polish"),
    ("Shipping", "shipped", lambda s: _clamp((s["shipped"] / s["total_projects"] - 0.6) * 2.5),
     lambda s: f"{s['shipped']} of {s['total_projects']} projects have a real remote"),
    ("Ghosting", "abandoned", lambda s: _clamp(s["abandoned"] / 6) if s["abandoned"] >= 3 else 0.0,
     lambda s: f"{s['abandoned']} repos abandoned (no remote, nothing recent)"),
    ("Spawning", "founder", lambda s: _clamp(s["active_repo_count"] / 12),
     lambda s: f"{s['active_repo_count']} repos had commits this year"),
    ("Wrangling", "merge", lambda s: _clamp(s["merge_ratio"] * 6),
     lambda s: f"{s['merge_count']} merge commits out of {s['total_commits']}"),
    ("Experimenting", "scattered", lambda s: _clamp((min(1, s["active_repo_count"] / 14) + s["abandoned_ratio"]) / 2),
     lambda s: f"{s['active_repo_count']} distinct repos touched, {s['abandoned']} didn't make it to a remote"),
    ("Launching", "infra", lambda s: _clamp(s["infra_share"] * 5),
     lambda s: f"{s['infra_commits']} of {s['total_commits']} commits touched deploy/CI/infra"),
    ("Sprinting", "burst", lambda s: _clamp(s["burst_ratio_norm"]),
     lambda s: f"busiest day had {s['busiest_day_commits']} commits vs. a {round(s['avg_commits_per_active_day'], 1)}/day average"),
    ("Grinding", "active", lambda s: _clamp(s["total_active_days"] / 280),
     lambda s: f"{s['total_active_days']} active days this year"),
    ("Polishing", "refactor", lambda s: _clamp(s["refactor_share"] * 3 + (1 - s["fix_share"]) * 0.15),
     lambda s: f"{s['refactor_commits']} refactor/cleanup commits, relatively few plain fixes"),
    ("Firefighting", "debug", lambda s: _clamp(s["fix_share"] * 3 + s["midnight_share"] * 0.3),
     lambda s: f"{s['fix_commits']} fix commits, {round(s['midnight_share'] * 100)}% of all commits at night"),
    ("Forging", "infra", lambda s: _clamp(s["infra_share"] * 3 + (s["shipped"] / s["total_projects"]) * 0.5),
     lambda s: f"{s['infra_commits']} infra-flavored commits across {s['shipped']} shipped projects"),
    ("Vanishing", "abandoned", lambda s: _clamp(s["abandoned_ratio"] * 1.5 * (1 - min(1, s["total_active_days"] / 150))),
     lambda s: f"{s['abandoned']} abandoned repos, only {s['total_active_days']} active days all year"),
    ("Resurrecting", "ongoing", lambda s: _clamp(s["ongoing"] / s["total_projects"]),
     lambda s: f"{s['ongoing']} of {s['total_projects']} projects still ongoing, no remote yet"),
    ("Hustling", "active", lambda s: _clamp(s["avg_commits_per_active_day"] / 15),
     lambda s: f"{round(s['avg_commits_per_active_day'], 1)} commits per active day on average"),
]

_NOUN_BANK = [
    ("Architect", "focused", lambda s: _clamp(s["top_project_share"]),
     lambda s: f"top project is {round(s['top_project_share'] * 100)}% of this year's commits"),
    ("Founder", "founder", lambda s: _clamp(s["active_repo_count"] / 12),
     lambda s: f"{s['active_repo_count']} repos had commits this year"),
    ("Debugger", "debug", lambda s: _clamp(s["fix_share"] * 3),
     lambda s: f"{s['fix_commits']} of {s['total_commits']} commits mention fixing something"),
    ("Wizard", "infra", lambda s: _clamp(s["infra_share"] * 5),
     lambda s: f"{s['infra_commits']} of {s['total_commits']} commits touched deploy/CI/infra"),
    ("Monk", "solo", lambda s: _clamp(s["top_project_share"] * (1.0 if s["active_repo_count"] <= 3 else 0.3)),
     lambda s: f"{s['active_repo_count']} repos touched, top one is {round(s['top_project_share'] * 100)}% of commits"),
    ("Nomad", "scattered", lambda s: _clamp(min(1, s["active_repo_count"] / 14) * (1 - s["top_project_share"])),
     lambda s: f"{s['active_repo_count']} repos touched, no single one dominant"),
    ("Sprinter", "burst", lambda s: _clamp(s["burst_ratio_norm"]),
     lambda s: f"busiest day had {s['busiest_day_commits']} commits vs. a {round(s['avg_commits_per_active_day'], 1)}/day average"),
    ("Ghost", "sparse", lambda s: _clamp((1 - min(1, s["total_active_days"] / 300)) * (1.0 if s["shipped"] > 0 else 0.5)),
     lambda s: f"only {s['total_active_days']} active days, but {s['shipped']} shipped projects"),
    ("Gremlin", "night", lambda s: _clamp(s["fix_share"] * 2 + s["midnight_share"]),
     lambda s: f"{s['fix_commits']} fix commits, {round(s['midnight_share'] * 100)}% of commits at night"),
    ("Overlord", "infra", lambda s: _clamp(s["infra_share"] * 4),
     lambda s: f"{s['infra_commits']} of {s['total_commits']} commits touched deploy/CI/infra"),
    ("Tinkerer", "debug", lambda s: _clamp(s["fix_share"] * 2 + s["refactor_share"] * 2),
     lambda s: f"{s['fix_commits']} fix commits and {s['refactor_commits']} refactor commits"),
    ("Phantom", "night", lambda s: _clamp(s["midnight_share"] * (1 - min(1, s["total_active_days"] / 300))),
     lambda s: f"{round(s['midnight_share'] * 100)}% night commits across only {s['total_active_days']} active days"),
    ("Ringmaster", "merge", lambda s: _clamp(s["merge_ratio"] * 6),
     lambda s: f"{s['merge_count']} merge commits out of {s['total_commits']}"),
    ("Artisan", "refactor", lambda s: _clamp(s["refactor_share"] * 4),
     lambda s: f"{s['refactor_commits']} of {s['total_commits']} commits were refactor/cleanup/polish"),
    ("Outlaw", "abandoned", lambda s: _clamp(s["abandoned_ratio"] + s["weekend_share"] * 0.5),
     lambda s: f"{s['abandoned']} abandoned repos, {round(s['weekend_share'] * 100)}% weekend commits"),
    ("Sentinel", "weekend", lambda s: _clamp(s["weekend_share"] * 0.5 + s["midnight_share"] * 0.5),
     lambda s: f"{round(s['weekend_share'] * 100)}% weekend, {round(s['midnight_share'] * 100)}% night commits"),
    ("Hacker", "fallback", lambda s: 0.05,
     lambda s: "fallback -- no single signal was strong enough to stand out this year"),
]

_MODIFIER_THRESHOLD = 0.3
_SECONDARY_MIN_SCORE = 0.15


def _rank_bank(bank: list, signals: dict) -> list[dict]:
    ranked = [
        {"word": word, "concept": concept, "score": round(score_fn(signals), 3), "evidence": evidence_fn(signals)}
        for word, concept, score_fn, evidence_fn in bank
    ]
    ranked.sort(key=lambda w: w["score"], reverse=True)
    return ranked


def _pick(ranked: list[dict], used_concepts: set, threshold: float, mandatory: bool = False) -> dict | None:
    """First word in `ranked` whose concept isn't already used in this
    name and whose score clears `threshold` (ignored if `mandatory`)."""
    for word in ranked:
        if word["concept"] in used_concepts:
            continue
        if mandatory or word["score"] >= threshold:
            return word
    return None


def _compose(noun_rank: int, slot1_ranked: list, slot2_ranked: list, noun_ranked: list) -> dict | None:
    """Builds one full name anchored on the noun at `noun_rank` (0 =
    best, 1 = runner-up, ...), then greedily fills slot2 then slot1 with
    the best-scoring word that doesn't repeat a concept already used.
    """
    if noun_rank >= len(noun_ranked):
        return None
    noun = noun_ranked[noun_rank]
    used = {noun["concept"]}
    slot2 = _pick(slot2_ranked, used, _MODIFIER_THRESHOLD)
    if slot2:
        used.add(slot2["concept"])
    slot1 = _pick(slot1_ranked, used, _MODIFIER_THRESHOLD)
    included = [w for w in (slot1, slot2, noun) if w is not None]
    label = " ".join(w["word"] for w in included)
    score = round(sum(w["score"] for w in included) / len(included), 3)
    evidence = [w["evidence"] for w in included]
    return {"archetype": label, "score": score, "evidence": evidence}


def score_archetypes(signals: dict) -> dict:
    """Combinatorial, auditable archetype naming -- replaces both the old
    fixed 10-archetype list and "AI picks one by feel" with three
    independently-scored word banks (see _MODIFIER_BANK_1/2, _NOUN_BANK)
    built from the same real git signals. The noun is always present;
    each modifier only appears if it actually clears a threshold *and*
    isn't about the same underlying signal as a word already chosen, so
    results range from a single word to three, never repeat themselves
    ("Founding Founder"), and the combinations number in the thousands
    rather than a fixed handful.
    """
    total_commits = max(1, signals["total_commits"])
    burst_ratio = (
        signals["busiest_day_commits"] / signals["avg_commits_per_active_day"]
        if signals["avg_commits_per_active_day"] > 0
        else 0
    )
    total_projects = max(1, signals["shipped"] + signals["ongoing"] + signals["abandoned"])
    # A handful of commits produces noisy, exploding ratios (e.g. 3 of 4
    # commits mentioning "fix" isn't evidence of anything) -- dampen
    # share-based signals toward 0 until there's a real sample size.
    sample_confidence = min(1.0, total_commits / 15)
    s = {
        **signals,
        "total_commits": total_commits,
        "total_projects": total_projects,
        "fix_share": (signals["fix_commits"] / total_commits) * sample_confidence,
        "refactor_share": (signals["refactor_commits"] / total_commits) * sample_confidence,
        "infra_share": (signals["infra_commits"] / total_commits) * sample_confidence,
        "merge_ratio": (signals["merge_count"] / total_commits) * sample_confidence,
        "abandoned_ratio": signals["abandoned"] / (total_projects + 1),
        # A bursty day needs to be well above a *meaningfully busy* average,
        # not just a little above a sparse one -- requires >3.5x the daily
        # average, scaled over a wider band, so an ordinary lumpy week
        # doesn't automatically max this out.
        "burst_ratio_norm": _clamp(max(0.0, (burst_ratio - 3.5) / 9)) * sample_confidence,
    }

    slot1 = _rank_bank(_MODIFIER_BANK_1, s)
    slot2 = _rank_bank(_MODIFIER_BANK_2, s)
    noun = _rank_bank(_NOUN_BANK, s)

    primary = _compose(0, slot1, slot2, noun)
    # secondary: the full name anchored on the *second*-best noun (a
    # genuinely different identity, not just a synonym swap), kept only
    # if it differs from primary and still clears a minimum bar.
    secondary_candidate = _compose(1, slot1, slot2, noun)
    secondary = (
        secondary_candidate
        if secondary_candidate
        and primary
        and secondary_candidate["archetype"] != primary["archetype"]
        and secondary_candidate["score"] >= _SECONDARY_MIN_SCORE
        else None
    )

    confidence = "high" if total_commits >= 20 else ("estimated" if total_commits >= 5 else "unknown")
    n1, n2, n3 = len(_MODIFIER_BANK_1), len(_MODIFIER_BANK_2), len(_NOUN_BANK)
    # Real combinatorial fact (size of the word banks), not a claim about
    # other users -- see docs/SPOTIFY_WRAPPED_RESEARCH.md's explicit
    # warning against faking a population percentile we have no data for.
    # This is the deliberately honest substitute: the actual size of the
    # name-space the scoring engine draws from.
    total_possible_names = n1 * n2 * n3 + n1 * n3 + n2 * n3 + n3
    return {
        "primary": primary,
        "secondary": secondary,
        "totalPossibleNames": total_possible_names,
        "confidence": confidence,
        "slots": {"tempo": slot1[:5], "behavior": slot2[:5], "noun": noun[:5]},
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", action="append", default=[], help="Repeatable. Default: $HOME.")
    parser.add_argument("--year", type=int, default=time.localtime().tm_year)
    parser.add_argument("--stale-days", type=int, default=90)
    parser.add_argument("--max-depth", type=int, default=6)
    parser.add_argument("--max-examples", type=int, default=8)
    parser.add_argument(
        "--author",
        action="append",
        default=[],
        help="Repeatable regex passed to `git log --author`, so only this "
        "person's own commits count (not a vendored/cloned repo's upstream "
        "history, and not collaborators' commits in a shared repo). "
        "Default: every email/name git config knows about on this machine.",
    )
    parser.add_argument("--out")
    args = parser.parse_args()

    configured_email = run_git(Path.home(), "config", "user.email")
    configured_name = run_git(Path.home(), "config", "user.name")
    authors = args.author or sorted({configured_email, configured_name} - {""})
    if not authors:
        print("error: no --author given and git config has no user.email/user.name", file=sys.stderr)
        return 1
    # Multiple --author flags are OR'd together by git itself; building one
    # regex here instead would need POSIX BRE alternation (\|), which
    # Python's re.escape doesn't produce, so pass each author as its own flag.
    author_flags = [f"--author={a}" for a in authors]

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
    per_repo: list[dict] = []
    oldest_repo_name: str | None = None
    oldest_repo_epoch: float | None = None
    all_commits: list[dict] = []

    for repo in repos:
        name = repo.name

        remote = run_git(repo, "remote", "get-url", "origin")
        has_remote = bool(remote)

        last_commit_epoch = run_git(repo, "log", "-1", "--format=%ct")
        last_commit_ts = float(last_commit_epoch) if last_commit_epoch else None

        first_commit_epoch = run_git(
            repo, "log", "--reverse", "-1", "--format=%ct",
            *author_flags,
        )
        first_commit_ts = float(first_commit_epoch) if first_commit_epoch else None
        if first_commit_ts is not None and (
            oldest_repo_epoch is None or first_commit_ts < oldest_repo_epoch
        ):
            oldest_repo_epoch = first_commit_ts
            oldest_repo_name = name

        if has_remote:
            shipped += 1
        elif last_commit_ts is not None and last_commit_ts >= stale_cutoff:
            ongoing += 1
        else:
            abandoned += 1
            if len(abandoned_examples) < args.max_examples:
                abandoned_examples.append(name)

        repo_commits = parse_commits(repo, year_start, year_end, author_flags)
        all_commits.extend(repo_commits)

        repo_insertions = sum(c["insertions"] for c in repo_commits)
        repo_deletions = sum(c["deletions"] for c in repo_commits)
        total_insertions += repo_insertions
        total_deletions += repo_deletions

        for c in repo_commits:
            monthly[c["date"][:7]] = monthly.get(c["date"][:7], 0) + 1

        if repo_commits or repo_insertions:
            per_repo.append({
                "name": name,
                "commits": len(repo_commits),
                "linesAdded": repo_insertions,
                "hasRemote": has_remote,
            })

    kept = max(0, total_insertions - total_deletions)
    kept_share = round(kept / total_insertions, 2) if total_insertions else None

    top_projects = sorted(per_repo, key=lambda r: r["linesAdded"], reverse=True)[:5]
    oldest_tech = (
        {
            "repoName": oldest_repo_name,
            "date": time.strftime("%Y-%m-%d", time.localtime(oldest_repo_epoch)),
            "confidence": "high",
        }
        if oldest_repo_epoch is not None
        else None
    )

    active_months = [
        {"month": m, "conversationCount": n, "confidence": "high"}
        for m, n in sorted(monthly.items())
    ]

    # --- activity patterns & commit analysis, all from all_commits ---
    total_commits = len(all_commits)
    hour_counts = Counter(c["hour"] for c in all_commits)
    commit_hour_histogram = [
        {"hour": h, "commits": hour_counts.get(h, 0)} for h in range(24)
    ]
    night_commits = sum(1 for c in all_commits if c["hour"] in NIGHT_HOURS)
    weekend_commits = sum(1 for c in all_commits if c["weekday"] in WEEKEND_DAYS)
    midnight_share = round(night_commits / total_commits, 3) if total_commits else None
    weekend_share = round(weekend_commits / total_commits, 3) if total_commits else None

    day_counts = Counter(c["date"] for c in all_commits)
    active_dates = set(day_counts)
    streak = longest_streak(active_dates)
    total_active_days = len(active_dates)
    busiest_day = max(day_counts.items(), key=lambda kv: kv[1]) if day_counts else None
    busiest_month = max(monthly.items(), key=lambda kv: kv[1])[0] if monthly else None
    avg_commits_per_active_day = round(total_commits / total_active_days, 2) if total_active_days else 0.0

    activity_patterns = {
        "commitHourHistogram": commit_hour_histogram,
        "midnightCommitShare": midnight_share,
        "weekendCommitShare": weekend_share,
        "longestStreakDays": streak,
        "totalActiveDays": total_active_days,
        "busiestDay": (
            {"date": busiest_day[0], "commits": busiest_day[1]} if busiest_day else None
        ),
        "busiestMonth": busiest_month,
        "avgCommitsPerActiveDay": avg_commits_per_active_day,
        "confidence": "high" if total_commits else "unknown",
    }

    biggest_commit = max(all_commits, key=lambda c: c["changed"], default=None)
    largest_addition = max((c["insertions"] for c in all_commits), default=0)
    largest_deletion = max((c["deletions"] for c in all_commits), default=0)
    top_words, top_prefixes, category_counts = classify_words([c["subject"] for c in all_commits])
    merge_count = sum(1 for c in all_commits if c["is_merge"])
    active_repo_count = len({c["repo"] for c in all_commits})

    sorted_by_date = sorted(all_commits, key=lambda c: (c["date"], c["hour"]))
    first_commit_of_year = (
        {"date": sorted_by_date[0]["date"], "repo": sorted_by_date[0]["repo"]}
        if sorted_by_date
        else None
    )
    last_commit_of_year = (
        {"date": sorted_by_date[-1]["date"], "repo": sorted_by_date[-1]["repo"]}
        if sorted_by_date
        else None
    )

    commit_analysis = {
        "biggestCommit": (
            {
                "repo": biggest_commit["repo"],
                "changedLines": biggest_commit["changed"],
                "message": biggest_commit["subject"],
            }
            if biggest_commit and biggest_commit["changed"] > 0
            else None
        ),
        "largestAddition": largest_addition,
        "largestDeletion": largest_deletion,
        "topMessageWords": [{"word": w, "count": n} for w, n in top_words],
        "topMessagePrefixes": [{"prefix": p, "count": n} for p, n in top_prefixes],
        "firstCommitOfYear": first_commit_of_year,
        "lastCommitOfYear": last_commit_of_year,
        "mergeCommitCount": merge_count,
        "activeRepoCount": active_repo_count,
        "confidence": "high" if total_commits else "unknown",
    }

    top_project_share = (
        round(top_projects[0]["commits"] / total_commits, 3)
        if top_projects and total_commits
        else 0.0
    )
    archetype = score_archetypes({
        "total_commits": total_commits,
        "midnight_share": midnight_share or 0.0,
        "weekend_share": weekend_share or 0.0,
        "active_repo_count": active_repo_count,
        "abandoned": abandoned,
        "shipped": shipped,
        "ongoing": ongoing,
        "fix_commits": category_counts["fix"],
        "refactor_commits": category_counts["refactor"],
        "infra_commits": category_counts["infra"],
        "top_project_share": top_project_share,
        "total_active_days": total_active_days,
        "busiest_day_commits": busiest_day[1] if busiest_day else 0,
        "avg_commits_per_active_day": avg_commits_per_active_day,
        "merge_count": merge_count,
        "longest_streak_days": streak,
    })

    result = {
        "reposScanned": len(repos),
        "activeMonths": active_months,
        "activityPatterns": activity_patterns,
        "commitAnalysis": commit_analysis,
        "archetype": archetype,
        "topProjects": top_projects,
        "oldestTech": oldest_tech,
        "projects": {
            "shipped": shipped,
            "ongoing": ongoing,
            "abandoned": abandoned,
            "abandonedExamples": abandoned_examples,
        },
        "slop": {
            "generatedVolumeEstimate": f"{total_insertions:,} lines added across {args.year} (real git diff stats)",
            "totalLinesAdded": total_insertions,
            "keptOrShippedShare": kept_share,
            "confidence": "high" if total_insertions else "unknown",
        },
        "notes": (
            f"Derived from `git log` across {len(repos)} real repositories under "
            f"{roots}, not from any chat log, so it is not limited by any "
            "platform's log retention. 'shipped' means the repo has a configured "
            "git remote (actually pushed somewhere); 'ongoing' vs 'abandoned' is "
            f"based on whether the last commit is within {args.stale_days} days. "
            f"Commit/line/date numbers are filtered to --author matching "
            f"{authors!r}, so a cloned or vendored repo (e.g. a dependency's "
            "source checked out locally) doesn't inflate these numbers with "
            "someone else's commit history. activityPatterns/commitAnalysis use "
            "the committer's recorded local time (git --date=format on %ad), not "
            "UTC, and cannot detect amended or force-pushed commits (no reflog "
            "access). archetype.primary/secondary are composed from up to "
            "three independently-scored words (tempo + behavior + noun) over "
            "these same stats -- see archetype.slots for every word's score "
            "and evidence, not just the words that won."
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
