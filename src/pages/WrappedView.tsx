import { useRef, useEffect, useMemo, useState, type ReactNode } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import type { Wrapped } from "../schema/wrapped";
import { parseWrapped } from "../schema/wrapped";
import { downloadShareCard } from "../lib/shareCard";
import { useCountUp } from "../lib/useCountUp";
import { prefersReducedMotion } from "../lib/motion";
import {
  MIN_ACTIVE_MONTHS,
  MIN_LANGUAGES,
  MIN_TOPICS,
  MIN_TOTAL_CONVERSATIONS,
} from "../lib/thresholds";
import StoryDeck from "../components/StoryDeck";

gsap.registerPlugin(useGSAP);

type Tone =
  | "intro"
  | "stat"
  | "topics"
  | "coding"
  | "slop"
  | "projects"
  | "roastlines"
  | "archetype"
  | "share";

type GhostAnim = "pulse" | "flicker" | "draw" | "brackets";

const TONE_BG: Record<Tone, string> = {
  intro: "var(--color-violet)",
  stat: "var(--color-cobalt)",
  topics: "var(--color-teal)",
  coding: "var(--color-teal)",
  slop: "linear-gradient(145deg, var(--color-flame), var(--color-flame-dark))",
  projects: "var(--color-crimson)",
  roastlines: "var(--color-ink)",
  archetype: "var(--color-magenta)",
  share: "var(--color-paper)",
};

const TONE_FG: Record<Tone, string> = {
  intro: "var(--color-paper)",
  stat: "var(--color-paper)",
  topics: "var(--color-ink)",
  coding: "var(--color-ink)",
  slop: "var(--color-paper)",
  projects: "var(--color-paper)",
  roastlines: "var(--color-lime)",
  archetype: "var(--color-paper)",
  share: "var(--color-ink)",
};

// Small scattered glyphs drawn from dev/git vocabulary, not generic
// confetti -- each tone gets marks tied to its own content (diff marks on
// the stat card, ship/abandon marks on the projects card, etc.).
// A few of these are small dev-culture references, not pure abstraction --
// a git branch mark for the "git blame" intro, the "404"/"NaN"/"NULL"/"LGTM"
// tokens real developers actually type, matching each card's own subject
// instead of decorating it with something unrelated.
const TONE_GLYPHS: Record<Tone, string[]> = {
  intro: ["●", "○", "⎇", "╱", "~>"],
  stat: ["404", "+", "–", "·", "ERR"],
  topics: ["“", "”", "#", "2am", "lol"],
  coding: ["{", "}", "NaN", "<>", "TODO"],
  slop: ["░", "▓", "⚠", "NULL", "rm -rf"],
  projects: ["✓", "✗", "LGTM", "—", "ship it"],
  roastlines: ["▌", "“", "”", "·", "lgtm?"],
  archetype: ["✦", "✧", "★", "·", "beta"],
  share: ["✓", "●", "#", "·", "OK"],
};

// One deliberate wash blob per tone (position + size chosen per card, not
// a repeated recipe) -- a soft offset color shape for depth, skipped on
// the two tones that already carry their own gradient/dark treatment.
const TONE_WASH: Partial<Record<Tone, { top: string; left: string; size: string; mix: string }>> = {
  intro: { top: "6%", left: "55%", size: "60vw", mix: "color-mix(in srgb, var(--color-violet) 55%, white)" },
  stat: { top: "62%", left: "8%", size: "55vw", mix: "color-mix(in srgb, var(--color-cobalt) 55%, white)" },
  topics: { top: "10%", left: "-15%", size: "65vw", mix: "color-mix(in srgb, var(--color-teal) 55%, white)" },
  coding: { top: "58%", left: "68%", size: "55vw", mix: "color-mix(in srgb, var(--color-teal) 40%, black)" },
  projects: { top: "2%", left: "70%", size: "55vw", mix: "color-mix(in srgb, var(--color-crimson) 55%, white)" },
  roastlines: { top: "70%", left: "40%", size: "60vw", mix: "color-mix(in srgb, var(--color-ink) 70%, white)" },
  archetype: { top: "14%", left: "78%", size: "60vw", mix: "color-mix(in srgb, var(--color-magenta) 50%, white)" },
  share: { top: "72%", left: "-10%", size: "55vw", mix: "color-mix(in srgb, var(--color-paper) 75%, black)" },
};

/** Deterministic pseudo-random scatter (same card type always looks the
 * same), biased toward the margins so it never collides with the
 * centered text column. */
function scatterPositions(count: number, seed: number) {
  let s = seed;
  const rand = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return (s % 1000) / 1000;
  };
  return Array.from({ length: count }, () => {
    const topBand = rand() < 0.5;
    const top = topBand ? 4 + rand() * 14 : 78 + rand() * 16;
    const left = 4 + rand() * 92;
    const size = 0.7 + rand() * 1.3;
    const rotate = Math.round(rand() * 40 - 20);
    const opacity = 0.08 + rand() * 0.1;
    return { top, left, size, rotate, opacity };
  });
}

function GlyphField({ tone, seed }: { tone: Tone; seed: number }) {
  const reduced = prefersReducedMotion();
  const glyphs = TONE_GLYPHS[tone];
  const positions = scatterPositions(10, seed);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 select-none overflow-hidden">
      {positions.map((p, i) => (
        <span
          key={i}
          className="absolute leading-none font-bold"
          style={{
            top: `${p.top}%`,
            left: `${p.left}%`,
            fontSize: `${p.size * 1.4}rem`,
            opacity: p.opacity,
            color: "currentColor",
            "--glyph-rotate": `${p.rotate}deg`,
            transform: `rotate(${p.rotate}deg)`,
            animation: reduced ? undefined : `glyph-float ${4 + (i % 3)}s ease-in-out ${i * 0.3}s infinite`,
          } as React.CSSProperties}
        >
          {glyphs[i % glyphs.length]}
        </span>
      ))}
    </div>
  );
}

// Keyed jokes, not one static line -- which specific burn shows up depends
// on this user's own top language, so two people running this tool get
// different roasts instead of the same template with different numbers
// swapped in.
const LANGUAGE_ROAST: Record<string, string> = {
  java: "Peak enterprise: you wrote a FactoryFactoryBean to solve a problem a function could have.",
  javascript: "Everything was truthy until the one time it mattered, then NaN showed up uninvited.",
  typescript: "You added types to JavaScript so the errors could happen at compile time instead, on principle.",
  python: "Significant whitespace, insignificant error handling. A bold ratio.",
  go: "`if err != nil` appears in your code more often than your own name.",
  rust: "You spent more time arguing with the borrow checker than with other humans this year.",
  c: "You manage your own memory now. Nobody asked you to. You did it anyway.",
  "c++": "Undefined behavior: technically a feature, emotionally a crime.",
  "c#": "Verbose, enterprise-grade, and somehow still your best option. Respect.",
  php: "It's 2026 and you're still out here. Admirable, in a specific way.",
  ruby: "Everything is an object, including your remaining patience.",
  kotlin: "Null safety by default, emotional safety: still pending.",
  swift: "Optionals everywhere. Your actual plans: also optional.",
  html: "Not a programming language, and yet here you are, shipping anyway.",
  css: "You fought the box model and the box model won, as always.",
  shell: "One wrong flag away from deleting something you'll miss.",
  sql: "SELECT * FROM regrets WHERE year = 2026. You ran it without a WHERE clause first, probably.",
};

function languageRoastLine(name: string): string {
  return (
    LANGUAGE_ROAST[name.trim().toLowerCase()] ??
    `${name} isn't even in the joke database. You're too niche to roast properly.`
  );
}

// Real, fixed, verifiable release years and one true fact each -- unlike
// the earlyAdopterContext card below, this needs no live lookup and can
// never come back stale or wrong, since the history doesn't change.
const LANGUAGE_FACTS: Record<string, { year: number; fact: string }> = {
  java: { year: 1995, fact: "the same year DVDs were invented" },
  javascript: { year: 1995, fact: "written in 10 days, by one person, at Netscape" },
  typescript: { year: 2012, fact: "started as an internal Microsoft project before anyone trusted it" },
  python: { year: 1991, fact: "named after Monty Python, not the snake" },
  go: { year: 2009, fact: "built at Google partly out of frustration with C++ build times" },
  rust: { year: 2015, fact: "started as one person's side project, not a company initiative" },
  c: { year: 1972, fact: "older than the floppy disk" },
  "c++": { year: 1985, fact: "the name is a pun: C, incremented by one" },
  "c#": { year: 2000, fact: "co-designed by the creator of Turbo Pascal" },
  php: { year: 1995, fact: "the P originally stood for Personal, as in Personal Home Page" },
  ruby: { year: 1995, fact: "designed with programmer happiness as an actual stated goal" },
  kotlin: { year: 2011, fact: "named after an island near St. Petersburg" },
  swift: { year: 2014, fact: "kept secret from most of Apple's own employees until launch day" },
  html: { year: 1993, fact: "wasn't originally meant to control how anything looked" },
  css: { year: 1996, fact: "proposed to stop everyone inventing their own styling hacks" },
  shell: { year: 1989, fact: "bash predates the World Wide Web" },
  sql: { year: 1974, fact: "older than most of the database engines people assume invented it" },
};

function languageAgeFact(name: string, currentYear: number): string | null {
  const entry = LANGUAGE_FACTS[name.trim().toLowerCase()];
  if (!entry) return null;
  const age = currentYear - entry.year;
  return `${name} turned ${age} this year. Fun fact: ${entry.fact}.`;
}

// Real, fixed, well-known dated tech-history events -- matched against a
// real commit date by month+day only (year ignored), so a hit means an
// actual calendar coincidence, never an invented one. Kept to events that
// are widely and consistently dated across sources.
const TECH_HISTORY: { month: number; day: number; year: number; event: string; source: string }[] = [
  { month: 1, day: 9, year: 2007, event: "The original iPhone was unveiled by Steve Jobs at Macworld.", source: "Apple keynote history, Jan 9 2007" },
  { month: 1, day: 24, year: 1984, event: "The original Macintosh went on sale.", source: "Apple product history, Jan 24 1984" },
  { month: 2, day: 4, year: 2004, event: "Facebook (as \"TheFacebook\") launched at Harvard.", source: "Facebook company history, Feb 4 2004" },
  { month: 3, day: 12, year: 1989, event: "Tim Berners-Lee submitted his original proposal for the World Wide Web at CERN.", source: "CERN WWW history, Mar 12 1989" },
  { month: 4, day: 1, year: 1976, event: "Apple Computer was founded.", source: "Apple company history, Apr 1 1976" },
  { month: 4, day: 3, year: 1973, event: "Martin Cooper made the first handheld mobile phone call.", source: "Motorola/telecom history, Apr 3 1973" },
  { month: 4, day: 7, year: 1969, event: "RFC 1 was published, the first of the series that still documents internet standards today.", source: "IETF RFC archive, Apr 7 1969" },
  { month: 4, day: 30, year: 1993, event: "CERN put the World Wide Web software into the public domain.", source: "CERN WWW history, Apr 30 1993" },
  { month: 6, day: 29, year: 2007, event: "The original iPhone went on sale.", source: "Apple product history, Jun 29 2007" },
  { month: 8, day: 6, year: 1991, event: "The first website, info.cern.ch, went live to the public.", source: "CERN WWW history, Aug 6 1991" },
  { month: 8, day: 9, year: 1995, event: "Netscape went public, kicking off the dot-com boom.", source: "Netscape IPO history, Aug 9 1995" },
  { month: 8, day: 12, year: 1981, event: "IBM released the original IBM PC.", source: "IBM product history, Aug 12 1981" },
  { month: 8, day: 24, year: 1995, event: "Windows 95 launched.", source: "Microsoft product history, Aug 24 1995" },
  { month: 8, day: 25, year: 1991, event: "Linus Torvalds posted the first public announcement of Linux.", source: "comp.os.minix Usenet post, Aug 25 1991" },
  { month: 9, day: 4, year: 1998, event: "Google was incorporated.", source: "Google company history, Sep 4 1998" },
  { month: 9, day: 9, year: 1947, event: "Engineers at Harvard found an actual moth jamming a relay in the Mark II computer, the origin of the term \"bug.\"", source: "Harvard Mark II logbook, Sep 9 1947" },
  { month: 10, day: 4, year: 2001, event: "The original iPod was announced.", source: "Apple product history, Oct 4 2001" },
  { month: 10, day: 29, year: 1969, event: "The first message was sent over ARPANET, from UCLA to Stanford.", source: "ARPANET history, Oct 29 1969" },
  { month: 11, day: 10, year: 1983, event: "Microsoft announced Windows.", source: "Microsoft company history, Nov 10 1983" },
  { month: 12, day: 3, year: 1992, event: "The first SMS text message was sent.", source: "GSM/telecom history, Dec 3 1992" },
  { month: 12, day: 9, year: 1968, event: "Douglas Engelbart gave \"The Mother of All Demos,\" debuting the mouse and hypertext.", source: "Stanford Research Institute demo, Dec 9 1968" },
];

function findDayInHistory(isoDate: string): { event: string; source: string; year: number } | null {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return null;
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const hit = TECH_HISTORY.find((e) => e.month === month && e.day === day);
  return hit ? { event: hit.event, source: hit.source, year: hit.year } : null;
}

export default function WrappedView() {
  const [data, setData] = useState<Wrapped | null>(null);
  const [missing, setMissing] = useState(false);
  const [loadError, setLoadError] = useState<string[] | null>(null);
  // Captured once per mount rather than read fresh in render, which is
  // what the linter's purity check wants for a Date.now() read.
  const now = useMemo(() => Date.now(), []);

  useEffect(() => {
    fetch("/my-wrapped.json")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const contentType = res.headers.get("content-type") ?? "";
        if (contentType.includes("text/html")) {
          throw new Error("not-found");
        }
        return res.text();
      })
      .then((text) => {
        const result = parseWrapped(text);
        if (!result.ok) {
          setLoadError(result.errors);
          return;
        }
        setData(result.data);
      })
      .catch(() => {
        setMissing(true);
      });
  }, []);

  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-ink px-6 text-center">
        <p className="text-paper/70">Couldn't validate your local Wrapped data:</p>
        <ul className="max-w-md list-disc space-y-1 pl-5 text-left text-sm text-flame">
          {loadError.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
        <p className="font-mono text-xs text-paper/40">
          public/my-wrapped.json didn't match the schema in src/schema/wrapped.ts.
        </p>
      </div>
    );
  }

  if (missing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-ink px-6 text-center">
        <p className="text-paper/70">No wrapped data found yet.</p>
        <p className="max-w-md font-mono text-xs text-paper/40">
          Tell your own Claude Code to follow SETUP_PROMPT.md. It builds
          public/my-wrapped.json from your real history, then this page
          loads it automatically.
        </p>
      </div>
    );
  }

  if (!data) return null;

  // Roast is the default experience, not an opt-in: only an explicit
  // `available: false` turns it off (e.g. truly no roast-worthy data was
  // found at all), never the mere absence of the field.
  const isRoast = data.roastProfile?.available !== false;
  const receipt = `claudewrap --year ${data.meta.year} --as ${data.meta.platform}`;

  const slides: ((active: boolean) => ReactNode)[] = [];

  // --- intro: word-by-word split reveal, headline anchored top, evidence pinned bottom ---
  slides.push((active) => (
    <Card tone="intro" receipt={receipt} ghost="’26" ghostAnim="draw" active={active} layout="split">
      <div>
        <IntroHeadline
          active={active}
          text={isRoast ? "Time to git blame yourself." : "Your year, compiled."}
        />
      </div>
      <div>
        <p className="text-lg opacity-70">
          {data.dataCoverage.overallConfidence} confidence
          {data.dataCoverage.coveragePercentOfYear != null &&
            ` · ~${data.dataCoverage.coveragePercentOfYear}% of the year`}
        </p>
        {data.dataCoverage.coveragePercentOfYear != null && (
          <CoverageTimeline pct={data.dataCoverage.coveragePercentOfYear} active={active} />
        )}
      </div>
    </Card>
  ));

  // --- total conversations (evidence threshold) ---
  const tc = data.stats?.totalConversations;
  const tcNumeric = tc ? Number(tc.value) : NaN;
  const tcMeetsThreshold =
    tc && (Number.isNaN(tcNumeric) || tcNumeric >= MIN_TOTAL_CONVERSATIONS);
  if (tcMeetsThreshold && tc) {
    slides.push((active) => (
      <Card tone="stat" receipt={receipt} ghost="#" ghostAnim="pulse" active={active} layout="split">
        <div>
          <p className="text-lg opacity-65">
            {isRoast ? "You said “hi claude” this many times:" : "You showed up this many times:"}
          </p>
          <Reveal active={active} variant="popStrong">
            <BigNumber value={tc.value} active={active} />
          </Reveal>
          {(data.stats?.activeMonths?.length ?? 0) > 1 && (
            <MiniSparkline months={data.stats!.activeMonths} active={active} />
          )}
        </div>
        <div>
          <p className="text-lg opacity-80">
            {isRoast
              ? "Cheaper than a therapist. Worse at setting boundaries about 2am messages."
              : "That's a lot of conversations to have with something that doesn't remember you tomorrow."}
          </p>
          {isRoast && (
            <p className="mt-2 font-mono text-xs opacity-45">
              Stack Overflow would've closed half of these as a duplicate.
            </p>
          )}
          <Confidence c={tc.confidence} />
        </div>
      </Card>
    ));
  }

  // --- active months (evidence threshold) ---
  const activeMonths = data.stats?.activeMonths ?? [];
  if (activeMonths.length >= MIN_ACTIVE_MONTHS) {
    const monthTotal = activeMonths.reduce((sum, m) => sum + (m.conversationCount ?? 0), 0);
    const monthAvg = monthTotal / activeMonths.length;
    const peakMonth = activeMonths.reduce(
      (best, m) => ((m.conversationCount ?? 0) > (best.conversationCount ?? 0) ? m : best),
      activeMonths[0],
    );
    const lowMonth = activeMonths.reduce(
      (worst, m) => ((m.conversationCount ?? 0) < (worst.conversationCount ?? 0) ? m : worst),
      activeMonths[0],
    );
    const peakRatio = monthAvg > 0 ? (peakMonth.conversationCount ?? 0) / monthAvg : 1;
    // A different roast depending on this person's own shape of the year,
    // not a fixed line everyone gets regardless of their actual numbers.
    const barRoast =
      peakRatio >= 2.5
        ? `${peakMonth.month} alone was ${Math.round(peakRatio * 10) / 10}x your average month. That's not a pattern, that's a crisis that happened to produce code.`
        : peakRatio <= 1.3
          ? "Remarkably consistent. No peaks, no crashes, just relentless, evenly-distributed vibe coding."
          : `${peakMonth.month} did the heavy lifting, ${lowMonth.month} barely showed up. Every year has a main character month.`;
    slides.push((active) => (
      <Card tone="stat" receipt={receipt} active={active} layout="top">
        <p className="text-lg opacity-65">
          {isRoast ? "Your commitment issues, visualized:" : "When you showed up:"}
        </p>
        <BarChart
          active={active}
          months={activeMonths}
          unitLabel={isRoast ? "commits per month, from real git history" : "conversations per month"}
        />
        <div className="mt-7 grid grid-cols-3 gap-3 border-t border-current/15 pt-5">
          <div>
            <p className="font-mono text-[10px] tracking-wide opacity-45">total</p>
            <p className="mt-1 text-xl font-bold">{monthTotal.toLocaleString()}</p>
          </div>
          <div>
            <p className="font-mono text-[10px] tracking-wide opacity-45">avg / month</p>
            <p className="mt-1 text-xl font-bold">{monthAvg.toFixed(1)}</p>
          </div>
          <div>
            <p className="font-mono text-[10px] tracking-wide opacity-45">peak</p>
            <p className="mt-1 truncate text-xl font-bold">{peakMonth.month}</p>
          </div>
        </div>
        <p className="mt-6 text-sm opacity-60">
          {isRoast ? barRoast : "Some months hit harder than others. That's allowed."}
        </p>
      </Card>
    ));
  }

  // --- topics (evidence threshold) ---
  if (data.topics.length >= MIN_TOPICS) {
    slides.push((active) => (
      <Card tone="topics" receipt={receipt} ghost="“" ghostAnim="draw" active={active} layout="top">
        <p className="text-lg opacity-65">
          {isRoast ? "What you spiraled about at 2am:" : "What you talked about:"}
        </p>
        <TopicsCloud active={active} topics={data.topics} />
        <p className="mt-7 border-t border-current/15 pt-5 text-sm opacity-60">
          {isRoast
            ? "Ranked by how often it ate your attention, not by how good an idea it was. Somewhere, a vibe-coding influencer is turning this exact list into a “47 SaaS apps in 30 days” thread."
            : "Ranked by how often it came up, most to least."}
        </p>
        {data.dataCoverage.coveragePercentOfYear != null &&
          data.dataCoverage.coveragePercentOfYear < 100 && (
            <p className="mt-2 font-mono text-xs opacity-40">
              Based on ~{data.dataCoverage.coveragePercentOfYear}% of the
              year's session logs, not the whole year.
            </p>
          )}
      </Card>
    ));
  }

  // --- coding profile (languages evidence threshold) ---
  if (data.codingProfile) {
    const cp = data.codingProfile;
    const showLanguages = cp.languages.length >= MIN_LANGUAGES;
    const codeShare = cp.codingVsNonCodingShare ?? 0;
    const codeSharePct = Math.round(codeShare * 100);
    // This measures how much of the activity was coding-related vs. not --
    // not who physically typed the code -- so the joke has to burn the
    // time split itself, not invent an authorship claim the data can't back.
    const vibeRoast =
      codeShare >= 0.7
        ? `${codeSharePct}% of this was actual code, not chit-chat. You don't vibe code, you grind code — congrats, that's somehow sadder.`
        : codeShare >= 0.4
          ? `Only ${codeSharePct}% of this was real code. The rest was you negotiating with Claude about what to name a variable.`
          : `${codeSharePct}% code. You didn't come here to program, you came here to talk to something that listens.`;
    slides.push((active) => (
      <Card tone="coding" receipt={receipt} ghost="{ }" ghostAnim="brackets" active={active} layout="top">
        <p className="text-lg opacity-65">
          {isRoast ? "How much of this was actually code:" : "Your coding profile:"}
        </p>
        <div className="mt-5 flex items-center gap-6">
          <RingStat pct={codeShare} active={active} size={128} />
          <p className="text-base opacity-70">
            {isRoast ? vibeRoast : "The rest was you, figuring out the plan."}
          </p>
        </div>
        {showLanguages && (
          <div className="mt-8">
            <p className="font-mono text-xs tracking-wide opacity-50">
              your top language:
            </p>
            <p className="mt-1 text-5xl leading-none font-extrabold">
              {cp.languages[0].name}
            </p>
            <p className="font-mono text-sm opacity-60">
              {Math.round(cp.languages[0].share * 100)}% of everything you wrote
            </p>
            {isRoast && (
              <p className="mt-2 text-sm opacity-75">{languageRoastLine(cp.languages[0].name)}</p>
            )}
            {languageAgeFact(cp.languages[0].name, data.meta.year) && (
              <p className="mt-2 font-mono text-xs opacity-45">
                {languageAgeFact(cp.languages[0].name, data.meta.year)}
              </p>
            )}
            <LanguageBar active={active} languages={cp.languages.slice(0, 6)} />
            {cp.languages.length > 1 && (
              <ul className="mt-4 space-y-1.5 font-mono text-sm opacity-70">
                {cp.languages.slice(1, 6).map((l, i) => (
                  <li key={l.name} className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ background: SHADE_COLORS[(i + 1) % SHADE_COLORS.length] }}
                    />
                    <span className="w-24 shrink-0">{l.name}</span>
                    <span className="opacity-60">{Math.round(l.share * 100)}%</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>
    ));
  }

  // --- external context: real, cited comparisons (usage stats, reputation
  // surveys, ecosystem figures) -- a list, since more than one honest
  // angle can apply to the same person; each entry only exists because the
  // setup step actually found a real match and sourced it ---
  for (const ec of data.insights?.externalContext ?? []) {
    // Pull a real percentage straight out of the claim's own text (if it
    // has one) to give this card an actual graphic, instead of every
    // externalContext entry being pure paragraph text.
    const pctMatch = ec.claim.match(/(\d{1,3}(?:\.\d+)?)%/);
    const pct = pctMatch ? Math.min(100, parseFloat(pctMatch[1])) : null;
    slides.push((active) => (
      <Card tone="archetype" receipt={receipt} ghost="%" ghostAnim="pulse" active={active} layout="split">
        <div>
          <p className="text-lg opacity-65">{isRoast ? "Receipts:" : "Where you stood:"}</p>
          <Reveal active={active} variant="impact">
            <p className="mt-3 text-5xl leading-tight font-extrabold">{ec.subject}</p>
          </Reveal>
          {pct != null && (
            <div className="mt-6">
              <RingStat pct={pct / 100} active={active} size={116} />
            </div>
          )}
        </div>
        <div>
          <p className="text-lg opacity-85">{ec.claim}</p>
          <Confidence c={ec.confidence} />
        </div>
      </Card>
    ));
  }

  // --- a real dependency this person actually ships, with its real
  // download count from the npm registry's own public API ---
  if (data.insights?.dependencyTrivia) {
    const dt = data.insights.dependencyTrivia;
    slides.push((active) => (
      <Card tone="coding" receipt={receipt} ghost="{ }" ghostAnim="brackets" active={active} layout="split">
        <div>
          <p className="text-lg opacity-65">
            {isRoast ? "A dependency doing more than you ever will:" : "One thing your code depends on:"}
          </p>
          <Reveal active={active} variant="impact">
            <p className="mt-3 text-4xl leading-tight font-extrabold">{dt.packageName}</p>
          </Reveal>
          <p className="mt-2 font-mono text-xs tracking-wide opacity-50">{dt.ecosystem} package</p>
        </div>
        <div>
          <BigNumber value={dt.downloads} active={active} />
          <p className="-mt-1 text-lg opacity-70">downloads in the {dt.period}</p>
          <p className="mt-5 text-base opacity-80">
            Per the {dt.source}.
            {isRoast && " It has never once pushed back on your pull request."}
          </p>
          <Confidence c={dt.confidence} />
        </div>
      </Card>
    ));
  }

  // --- top projects by lines shipped (ranked, #1 dominant) ---
  const rankedProjects = [...data.projects]
    .filter((p) => (p.linesAdded ?? 0) > 0)
    .sort((a, b) => (b.linesAdded ?? 0) - (a.linesAdded ?? 0))
    .slice(0, 5);
  if (rankedProjects.length >= 3) {
    const top = rankedProjects[0];
    slides.push((active) => (
      <Card tone="projects" receipt={receipt} ghost="①" ghostAnim="pulse" active={active} layout="top">
        <p className="text-lg opacity-65">
          {isRoast ? "What actually ate your year:" : "What you shipped the most of:"}
        </p>
        <Reveal active={active} variant="popStrong">
          <p className="mt-3 text-5xl leading-tight font-extrabold">{top.name}</p>
        </Reveal>
        {top.summary && <p className="mt-1 text-base opacity-60">{top.summary}</p>}
        {top.linesAdded != null && (
          <p className="mt-2 font-mono text-sm opacity-60">
            {top.linesAdded.toLocaleString()} lines · {top.commits} commits
            {isRoast && " · you may not be able to fully explain how this works anymore"}
          </p>
        )}
        {rankedProjects.length > 1 && (
          <ProjectRankBars
            active={active}
            projects={rankedProjects.slice(1)}
            maxValue={top.linesAdded ?? 1}
          />
        )}
        {isRoast && (
          <p className="mt-5 border-t border-current/15 pt-4 font-mono text-xs opacity-40">
            This is ranked by volume, not outcome — whether any of these
            actually shipped is a separate verdict, coming up next.
          </p>
        )}
      </Card>
    ));
  }

  // --- real GitHub stars on their own most-starred repo, fetched live
  // from the GitHub API, never estimated ---
  if (data.insights?.repoStars) {
    const rs = data.insights.repoStars;
    // Different joke by order of magnitude, not one flat line regardless
    // of whether this person has 0 stars or 10,000.
    const starRoast =
      rs.stars === 0
        ? "Zero stars. Not even you starred your own repo. Bold strategy."
        : rs.stars < 10
          ? `${rs.stars} ${rs.stars === 1 ? "person" : "people"} you've never met decided this was worth clicking a button for.`
          : rs.stars < 100
            ? `${rs.stars} strangers starred it. None of them opened an issue. Nobody reads the code, they just believe you.`
            : rs.stars < 1000
              ? "Actual strangers like this more than they like most of your other decisions."
              : "1,000+ strangers starred this without reading the code. You wouldn't even LGTM it yourself.";
    const restStars = rs.totalStarsAcrossOwnedRepos != null ? Math.max(0, rs.totalStarsAcrossOwnedRepos - rs.stars) : null;
    slides.push((active) => (
      <Card tone="stat" receipt={receipt} ghost="★" ghostAnim="pulse" active={active} layout="split">
        <div>
          <p className="text-lg opacity-65">
            {isRoast ? "Your most socially-validated repo:" : "Your most-starred repo:"}
          </p>
          <Reveal active={active} variant="popStrong">
            <p className="mt-3 text-5xl leading-tight font-extrabold">{rs.repoName}</p>
          </Reveal>
          <p className="mt-4 text-3xl font-extrabold">
            {rs.stars.toLocaleString()} ★{rs.forks != null && (
              <span className="ml-4 text-xl opacity-60">
                {rs.forks.toLocaleString()} fork{rs.forks === 1 ? "" : "s"}
              </span>
            )}
          </p>
        </div>
        <div>
          <p className="text-base opacity-70">
            {isRoast ? starRoast : "Pulled live from the GitHub API, not estimated."}
          </p>
          {restStars != null && rs.ownedRepoCount != null && rs.totalStarsAcrossOwnedRepos && (
            <div className="mt-6 flex items-center gap-6">
              <RingStat
                pct={rs.stars / rs.totalStarsAcrossOwnedRepos}
                active={active}
                size={128}
              />
              <p className="text-sm opacity-60">
                of every star across all{" "}
                {rs.ownedRepoCount.toLocaleString()} repos on your account
                went to this one. The rest is split across the other{" "}
                {rs.ownedRepoCount - 1}.
              </p>
            </div>
          )}
          <Confidence c={rs.confidence} />
        </div>
      </Card>
    ));
  }

  // --- oldest tech: the origin story ---
  if (data.insights?.oldestTech) {
    const ot = data.insights.oldestTech;
    const oldestDate = new Date(ot.date);
    const diffDays = Math.max(0, Math.floor((now - oldestDate.getTime()) / 86400000));
    const years = Math.floor(diffDays / 365);
    const remDays = diffDays % 365;
    const agoLabel = years > 0 ? `${years}y ${remDays}d ago` : `${diffDays}d ago`;
    const weekday = oldestDate.toLocaleDateString(undefined, { weekday: "long" });
    const matchedProject = data.projects.find((p) => p.name === ot.repoName);
    slides.push((active) => (
      <Card tone="archetype" receipt={receipt} ghost="0" ghostAnim="draw" active={active} layout="split">
        <div>
          <p className="text-lg opacity-65">
            {isRoast ? "Where this all started:" : "Your oldest commit:"}
          </p>
          <Reveal active={active} variant="impact">
            <p className="mt-3 text-4xl leading-tight font-extrabold">
              {oldestDate.toLocaleDateString(undefined, {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </p>
          </Reveal>
          <p className="mt-2 text-lg opacity-80">
            A {weekday}, in "{ot.repoName}".
          </p>
          {matchedProject && (
            <ul className="mt-5 grid grid-cols-2 gap-2.5 border-t border-current/15 pt-5">
              {matchedProject.status && (
                <li className="rounded-lg border border-current/20 px-3 py-2">
                  <p className="font-mono text-[10px] tracking-wide opacity-50">status</p>
                  <p className="mt-0.5 text-sm font-bold capitalize">{matchedProject.status}</p>
                </li>
              )}
              {matchedProject.commits != null && (
                <li className="rounded-lg border border-current/20 px-3 py-2">
                  <p className="font-mono text-[10px] tracking-wide opacity-50">commits since</p>
                  <p className="mt-0.5 text-sm font-bold">{matchedProject.commits.toLocaleString()}</p>
                </li>
              )}
              {matchedProject.linesAdded != null && (
                <li className="rounded-lg border border-current/20 px-3 py-2">
                  <p className="font-mono text-[10px] tracking-wide opacity-50">lines added</p>
                  <p className="mt-0.5 text-sm font-bold">{matchedProject.linesAdded.toLocaleString()}</p>
                </li>
              )}
            </ul>
          )}
        </div>
        <div>
          <p className="font-mono text-xs tracking-wide opacity-50">that was</p>
          <BigNumber value={diffDays} active={active} />
          <p className="-mt-1 text-lg opacity-70">days ago ({agoLabel})</p>
          <Timeline active={active} />
          <Confidence c={ot.confidence} />
        </div>
      </Card>
    ));
  }

  // --- a real, fixed, dated tech-history event that happens to share a
  // calendar day with one of this person's real commit dates -- only
  // rendered when an honest match actually exists, never forced ---
  const dayMatchCa = data.stats?.commitAnalysis;
  const dayMatch = (() => {
    const candidates: { date: string; label: string }[] = [];
    if (dayMatchCa?.firstCommitOfYear) candidates.push({ date: dayMatchCa.firstCommitOfYear.date, label: "your first commit of the year" });
    if (dayMatchCa?.lastCommitOfYear) candidates.push({ date: dayMatchCa.lastCommitOfYear.date, label: "your last commit of the year" });
    if (data.insights?.oldestTech) candidates.push({ date: data.insights.oldestTech.date, label: "your oldest commit" });
    for (const c of candidates) {
      const hit = findDayInHistory(c.date);
      if (hit) return { ...hit, yourEvent: c.label };
    }
    return null;
  })();
  if (dayMatch) {
    const yearsApart = Math.abs(data.meta.year - dayMatch.year);
    const direction = data.meta.year >= dayMatch.year ? "before" : "after";
    slides.push((active) => (
      <Card tone="coding" receipt={receipt} ghost="◷" ghostAnim="draw" active={active} layout="split">
        <div>
          <p className="text-lg opacity-65">Same calendar day:</p>
          <Reveal active={active} variant="impact">
            <p className="mt-3 text-3xl leading-tight font-extrabold">{dayMatch.event}</p>
          </Reveal>
        </div>
        <div>
          <p className="font-mono text-xs tracking-wide opacity-50">that was</p>
          <BigNumber value={yearsApart} active={active} />
          <p className="-mt-1 text-lg opacity-70">years {direction} {dayMatch.yourEvent}</p>
          <Timeline active={active} />
          <p className="mt-5 text-base opacity-80">
            Same month, same day. Unrelated, obviously, but the calendar didn't have to do that.
          </p>
          <p className="mt-4 border-t border-current/15 pt-4 font-mono text-xs opacity-45">
            {dayMatch.source}
          </p>
        </div>
      </Card>
    ));
  }

  // --- crime scene report: commit-hour / streak / biggest-commit evidence ---
  const ap = data.stats?.activityPatterns;
  const ca = data.stats?.commitAnalysis;
  if (ap && ca) {
    const midnightShare = ap.midnightCommitShare ?? 0;
    const weekendShare = ap.weekendCommitShare ?? 0;
    // Which specific accusation lands depends on this person's own hours,
    // not a single fixed "you code at night" line shown to everyone.
    const patternVerdict =
      midnightShare >= 0.3
        ? "Verdict: guilty of vibe coding past midnight and vibe debugging past 3am. The timestamps don't lie, even when you do."
        : weekendShare >= 0.35
          ? "Verdict: guilty of treating Saturday as a sprint day. Weekends are for rest, allegedly."
          : midnightShare < 0.05 && weekendShare < 0.15
            ? "Verdict: suspiciously well-adjusted hours. The deadline just hasn't arrived yet."
            : `Verdict: ${Math.round(midnightShare * 100)}% midnight, ${Math.round(weekendShare * 100)}% weekend. Not enough of either to call it a pattern. Even your burnout lacks commitment.`;
    slides.push((active) => (
      <Card tone="slop" receipt={receipt} ghost="⌁" ghostAnim="flicker" active={active} layout="top">
        <p className="text-lg opacity-75">
          {isRoast ? "Case file: the commit history" : "Your commit patterns"}
        </p>
        {ap.commitHourHistogram.length > 0 && (
          <ActivityClock
            active={active}
            hours={ap.commitHourHistogram}
            midnightShare={ap.midnightCommitShare}
            weekendShare={ap.weekendCommitShare}
            busiestDay={ap.busiestDay}
            avgPerDay={ap.avgCommitsPerActiveDay}
          />
        )}
        <ul className="mt-6 divide-y divide-current/15 border-y border-current/15 font-mono text-sm">
          {ap.longestStreakDays != null && (
            <EvidenceRow label="streak" value={`${ap.longestStreakDays}d`} />
          )}
          {ca.biggestCommit && (
            <EvidenceRow
              label="biggest commit"
              value={`${ca.biggestCommit.changedLines.toLocaleString()} lines`}
              detail={ca.biggestCommit.message}
            />
          )}
          {(ca.topMessagePrefixes[0] ?? ca.topMessageWords[0]) && (
            <EvidenceRow
              label={ca.topMessagePrefixes[0] ? "top commit prefix" : "top word"}
              value={
                ca.topMessagePrefixes[0]
                  ? `"${ca.topMessagePrefixes[0].prefix}" ×${ca.topMessagePrefixes[0].count}`
                  : `"${ca.topMessageWords[0].word}" ×${ca.topMessageWords[0].count}`
              }
            />
          )}
          {ca.mergeCommitCount != null && ca.mergeCommitCount > 0 && (
            <EvidenceRow label="merges" value={`${ca.mergeCommitCount}`} />
          )}
          {ca.activeRepoCount != null && ca.activeRepoCount > 0 && (
            <EvidenceRow label="active repos" value={`${ca.activeRepoCount}`} />
          )}
          {ca.firstCommitOfYear && ca.lastCommitOfYear && (
            <EvidenceRow
              label="commit span"
              value={`${new Date(ca.firstCommitOfYear.date).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })} → ${new Date(ca.lastCommitOfYear.date).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })}`}
            />
          )}
        </ul>
        <p className="mt-8 text-sm opacity-60">
          {isRoast ? patternVerdict : "All numbers above are pulled straight from your real git history."}
        </p>
        {isRoast && (
          <p className="mt-1 font-mono text-xs opacity-40">
            Case file compiled by `git log`. No vibes were consulted, no alibis accepted.
          </p>
        )}
        <Confidence c={ap.confidence} />
      </Card>
    ));
  }

  // --- scale-of-output gimmick: their own real total-lines number,
  // reframed against a fixed, real, well-known reference figure (the King
  // James Bible's word count), Spotify-Wrapped-style -- the comparison
  // itself is playful, not literal, and says so, but the two numbers on
  // either side of it are both real ---
  const totalLinesAdded = data.roastProfile?.slop?.totalLinesAdded;
  if (isRoast && totalLinesAdded) {
    const BIBLE_WORDS = 783_137; // King James Bible, a commonly cited word count
    const multiple = totalLinesAdded / BIBLE_WORDS;
    slides.push((active) => (
      <Card tone="stat" receipt={receipt} ghost="#" ghostAnim="pulse" active={active} layout="top">
        <p className="text-lg opacity-65">Scale check:</p>
        <Reveal active={active} variant="impact">
          <p className="mt-3 text-5xl leading-none font-extrabold">
            {totalLinesAdded.toLocaleString()} lines
          </p>
        </Reveal>
        <p className="mt-5 text-lg opacity-85">
          {multiple >= 1
            ? `That's ${multiple.toFixed(1)}x the King James Bible, if every line counted as a word. It doesn't, but it's a fun number, and frankly yours has fewer plot holes.`
            : `That's ${Math.round(multiple * 100)}% of the King James Bible's word count, if every line counted as a word. It doesn't, but you're getting there.`}
        </p>
        {multiple >= 1 && <MultiplierPips active={active} multiple={multiple} />}
        <p className="mt-6 border-t border-current/15 pt-4 font-mono text-xs opacity-45">
          Real line count from `git log --shortstat`. The holy book is just here for scale.
        </p>
      </Card>
    ));
  }

  // --- real GitHub contribution count for the year, GitHub's own first-
  // party number, not derived from local git history ---
  if (data.insights?.githubActivity) {
    const ga = data.insights.githubActivity;
    slides.push((active) => (
      <Card tone="coding" receipt={receipt} ghost="●" ghostAnim="pulse" active={active} layout="split">
        <div>
          <p className="text-lg opacity-65">
            {isRoast ? "GitHub's own receipts:" : "Your GitHub contributions:"}
          </p>
          <Reveal active={active} variant="popStrong">
            <BigNumber value={ga.contributionsThisYear} active={active} />
          </Reveal>
          <p className="mt-2 text-lg opacity-80">
            {isRoast
              ? "Straight from GitHub's own graph. Every one of those little green squares is a real decision you made."
              : "Pulled live from GitHub's own contribution graph."}
          </p>
        </div>
        <div>
          {activeMonths.length > 1 && (
            <>
              <p className="font-mono text-xs tracking-wide opacity-50">your year, GitHub-style</p>
              <MonthHeatmap active={active} months={activeMonths} />
            </>
          )}
          <Confidence c={ga.confidence} />
        </div>
      </Card>
    ));
  }

  // --- roast: slop report ---
  if (isRoast && data.roastProfile) {
    const rp = data.roastProfile;
    slides.push((active) => (
      <Card tone="slop" receipt={receipt} ghost="%" ghostAnim="flicker" active={active} layout="top">
        <p className="text-lg opacity-75">The crime scene report</p>
        <Reveal active={active} variant="impact">
          <p className="mt-3 text-4xl font-extrabold">
            {rp.slop?.generatedVolumeEstimate ?? "A lot."}
          </p>
        </Reveal>
        {rp.slop?.keptOrShippedShare != null && (() => {
          const keptPct = Math.round(rp.slop.keptOrShippedShare * 100);
          // The verdict changes shape with the actual number instead of
          // reusing one line for a 90% keep rate and a 20% one alike.
          const keptRoast =
            keptPct >= 80
              ? `${keptPct}%+ kept. 'Production-ready' just means it compiled.`
              : keptPct >= 50
                ? "A coin flip's worth of your output survived. Statistically, you could've just guessed."
                : keptPct >= 25
                  ? "Most of it didn't make it. The code is gone, but the commit messages remain, insisting it was fine."
                  : "Almost none of it survived. This isn't a codebase, it's a crime scene with extra steps.";
          return (
            <div className="mt-8 flex items-center gap-7">
              <RingStat pct={rp.slop.keptOrShippedShare} active={active} size={152} label="kept" />
              <div>
                <p className="text-xl opacity-85">
                  Only {keptPct}% of the lines you typed made it to
                  production.
                </p>
                <p className="mt-2 font-mono text-sm opacity-80">{keptRoast}</p>
              </div>
            </div>
          );
        })()}
        {isRoast && rp.slop?.keptOrShippedShare != null && rp.projects && (
          <p className="mt-4 font-mono text-xs opacity-45">
            This is about surviving lines, not finished projects — that
            verdict's next, and it's a different kind of bad.
          </p>
        )}
        <Confidence c={rp.slop?.confidence} />
      </Card>
    ));

    if (rp.projects) {
      const projects = rp.projects;
      slides.push((active) => (
        <Card tone="projects" receipt={receipt} ghost="✓" ghostAnim="draw" active={active} layout="top">
          <p className="text-lg opacity-75">The verdict is in</p>
          <ProjectStats active={active} projects={projects} />
          <ShareBar
            active={active}
            label="shipped vs ongoing vs abandoned"
            colors={["var(--color-lime)", "currentColor", "rgba(255,246,233,0.5)"]}
            items={[
              { name: "Shipped", value: projects.shipped },
              { name: "Ongoing", value: projects.ongoing },
              { name: "Abandoned", value: projects.abandoned },
            ]}
          />
          {projects.abandonedExamples.length > 0 && (
            <>
              <p className="mt-10 font-mono text-xs tracking-wide opacity-50">
                rest in /dev/null:
              </p>
              <ul className="mt-2.5 flex flex-wrap gap-2">
                {projects.abandonedExamples.map((p) => (
                  <li
                    key={p}
                    className="rounded-full border border-current/20 px-3.5 py-1.5 font-mono text-sm opacity-70"
                  >
                    💀 {p}
                  </li>
                ))}
              </ul>
              <p className="mt-6 text-base opacity-70">
                Gone, but `git blame` still knows who did it.
              </p>
              <p className="mt-2 font-mono text-xs opacity-45">
                Each one was filed under "temporary workaround," right up until it got quietly rm -rf'd.
              </p>
            </>
          )}
        </Card>
      ));
    }

    if (rp.roastLines.length > 0) {
      slides.push((active) => (
        <Card tone="roastlines" receipt={receipt} ghost="”" ghostAnim="draw" active={active} layout="top">
          <p className="text-lg opacity-60">The roast</p>
          <div className="mt-6 overflow-hidden rounded-xl border border-current/20">
            <div className="flex items-center gap-1.5 border-b border-current/20 bg-current/5 px-4 py-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-current opacity-30" />
              <span className="h-2.5 w-2.5 rounded-full bg-current opacity-30" />
              <span className="h-2.5 w-2.5 rounded-full bg-current opacity-30" />
              <span className="ml-2 font-mono text-[10px] opacity-40">git log --roast</span>
            </div>
            <div className="px-5 py-5">
              <RoastLines active={active} lines={rp.roastLines} />
            </div>
          </div>
        </Card>
      ));
    }
  }

  // --- archetype: calmer label, then the biggest entrance in the deck ---
  // The combinatorial "1 of N possible names" fact used to be its own
  // follow-up card, but it only ever re-explained the archetype this card
  // just revealed -- folded in here as a footnote instead of a whole extra
  // beat (see docs/POST_AUDIT_ACTION_PLAN.md P1-3).
  if (data.insights?.personalityArchetype) {
    const arch = data.insights.personalityArchetype;
    const totalPossibleNames = arch.totalPossibleNames;
    slides.push((active) => (
      <Card tone="archetype" receipt={receipt} ghostAnim="draw" active={active} layout="top">
        <ArchetypeBadge
          active={active}
          label={isRoast ? "Your diagnosis" : "Your archetype"}
          words={arch.label.split(" ")}
          evidence={arch.evidence}
          secondary={arch.secondary}
        />
        <p className="mt-5 text-lg opacity-85">{arch.description}</p>
        {arch.tag && (
          <p className="mt-5 border-t border-current/15 pt-4 font-mono text-sm tracking-wide opacity-70">
            #{arch.tag}
            {arch.tagExplanation && (
              <span className="ml-2 opacity-60">: {arch.tagExplanation}</span>
            )}
          </p>
        )}
        {totalPossibleNames && (
          <p className="mt-5 border-t border-current/15 pt-4 font-mono text-xs opacity-45">
            1 of {totalPossibleNames.toLocaleString()} possible names this
            year's scoring engine could land on. Not a comparison to anyone
            else's year, just the real size of the name-space — your real
            commit history is what pointed it at "{arch.label}."
            {isRoast &&
              ` The algorithm didn't pick it. Your commits did, months ago, before you had a say in it.`}
          </p>
        )}
        {data.dataCoverage.coveragePercentOfYear != null &&
          data.dataCoverage.coveragePercentOfYear < 100 && (
            <p className="mt-2 font-mono text-xs opacity-40">
              Based on ~{data.dataCoverage.coveragePercentOfYear}% of the
              year's session logs, so this is a read on recent behavior,
              not the full year.
            </p>
          )}
        <Confidence c={arch.confidence} />
      </Card>
    ));
  }

  // --- share: the payoff card ---
  if (data.shareableHighlights.length > 0) {
    const highlight = data.shareableHighlights[0];
    const recap: { label: string; value: string }[] = [];
    if (data.stats?.totalConversations) {
      recap.push({ label: "conversations", value: String(data.stats.totalConversations.value) });
    }
    if (data.insights?.personalityArchetype) {
      recap.push({
        label: "archetype",
        value: data.insights.personalityArchetype.label.split("(")[0].trim(),
      });
    }
    if (data.roastProfile?.projects) {
      recap.push({ label: "shipped", value: String(data.roastProfile.projects.shipped) });
    }
    if (data.codingProfile?.languages?.[0]) {
      recap.push({ label: "top language", value: data.codingProfile.languages[0].name });
    }
    const dareNumber = data.roastProfile?.slop?.totalLinesAdded;
    const shareBg = isRoast
      ? "linear-gradient(145deg, var(--color-crimson), var(--color-flame-dark))"
      : undefined;
    const shareFg = isRoast ? "var(--color-paper)" : undefined;
    const shareWash = isRoast
      ? { top: "72%", left: "-10%", size: "55vw", mix: "color-mix(in srgb, var(--color-flame) 60%, black)" }
      : undefined;
    slides.push((active) => (
      <Card
        tone="share"
        receipt={receipt}
        ghost="✓"
        ghostAnim="draw"
        active={active}
        layout="split"
        bgOverride={shareBg}
        fgOverride={shareFg}
        washOverride={shareWash}
      >
        <div>
          <p className="text-lg opacity-70">{isRoast ? "The dare" : "Share this"}</p>
          <Reveal active={active} variant="dramatic">
            <h2 className="mt-3 text-4xl leading-tight font-extrabold">
              {highlight.headline}
            </h2>
          </Reveal>
          {highlight.subtext && (
            <p className="mt-4 text-lg opacity-85">{highlight.subtext}</p>
          )}
          {isRoast && dareNumber && (
            <p className="mt-5 border-t border-current/25 pt-4 text-xl font-extrabold">
              Beat {dareNumber.toLocaleString()} lines. Or stay quiet.
            </p>
          )}
        </div>
        <div>
          {recap.length > 0 && (
            <ul className="grid grid-cols-2 gap-3 border-t border-current/25 pt-5">
              {recap.map((r) => (
                <li key={r.label} className="rounded-lg border border-current/25 px-3 py-2.5">
                  <p className="font-mono text-[10px] tracking-wide opacity-70">{r.label}</p>
                  <p className="mt-0.5 text-base leading-snug font-bold break-words">{r.value}</p>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-5 font-mono text-xs opacity-70">
            {isRoast
              ? "No account, no server, no mercy. Just your real commits, roasted in public."
              : "No account. No server. Just you, way too many tokens, and this screenshot."}
          </p>
          {isRoast && (
            <p className="mt-3 text-sm font-bold opacity-95">
              Tag the friend with worse numbers.
            </p>
          )}
          <ShareActions
            active={active}
            onDownload={() => downloadShareCard(data)}
            onPublish={() => publishToDevindespair(data)}
            isRoast={isRoast}
          />
        </div>
      </Card>
    ));
  }

  return <StoryDeck slides={slides} />;
}

type CardLayout = "center" | "top" | "split";

function Card({
  children,
  tone,
  receipt,
  ghost,
  ghostAnim,
  active,
  layout = "center",
  bgOverride,
  fgOverride,
  washOverride,
}: {
  children: React.ReactNode;
  tone: Tone;
  receipt: string;
  ghost?: string;
  ghostAnim?: GhostAnim;
  active: boolean;
  layout?: CardLayout;
  bgOverride?: string;
  fgOverride?: string;
  washOverride?: { top: string; left: string; size: string; mix: string };
}) {
  const ghostWrapRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLSpanElement>(null);
  const bracketLeftRef = useRef<HTMLSpanElement>(null);
  const bracketRightRef = useRef<HTMLSpanElement>(null);
  const reduced = useRef(prefersReducedMotion());

  useGSAP(
    () => {
      if (reduced.current) return;

      if (ghostAnim === "brackets") {
        if (!bracketLeftRef.current || !bracketRightRef.current) return;
        if (!active) {
          gsap.set(bracketLeftRef.current, { x: -50, opacity: 0 });
          gsap.set(bracketRightRef.current, { x: 50, opacity: 0 });
          return;
        }
        gsap.fromTo(
          bracketLeftRef.current,
          { x: -70, opacity: 0 },
          { x: 0, opacity: 0.2, duration: 0.8, ease: "back.out(1.6)" },
        );
        gsap.fromTo(
          bracketRightRef.current,
          { x: 70, opacity: 0 },
          { x: 0, opacity: 0.2, duration: 0.8, ease: "back.out(1.6)", delay: 0.06 },
        );
        return;
      }

      if (!ghostRef.current) return;
      if (!active) {
        gsap.set(ghostRef.current, { opacity: 0.19, scale: 1, rotate: 0 });
        return;
      }

      if (ghostAnim === "pulse") {
        const tl = gsap.timeline();
        tl.fromTo(
          ghostRef.current,
          { opacity: 0, scale: 0.85 },
          { opacity: 0.2, scale: 1, duration: 0.8, ease: "power2.out" },
        ).to(ghostRef.current, {
          opacity: 0.28,
          scale: 1.035,
          duration: 1.8,
          ease: "sine.inOut",
          yoyo: true,
          repeat: -1,
        });
      } else if (ghostAnim === "flicker") {
        const tl = gsap.timeline();
        tl.fromTo(
          ghostRef.current,
          { opacity: 0 },
          { opacity: 0.2, duration: 0.4 },
        ).to(ghostRef.current, {
          opacity: 0.08,
          duration: 0.3,
          ease: "power1.inOut",
          yoyo: true,
          repeat: -1,
          repeatRefresh: true,
        });
      } else if (ghostAnim === "draw") {
        gsap.fromTo(
          ghostRef.current,
          { opacity: 0, scale: 0.3, rotate: -35 },
          { opacity: 0.2, scale: 1, rotate: 0, duration: 1, ease: "elastic.out(1, 0.6)" },
        );
      } else {
        gsap.fromTo(
          ghostRef.current,
          { opacity: 0, scale: 0.8 },
          { opacity: 0.19, scale: 1, duration: 0.7, ease: "power2.out" },
        );
      }
    },
    { dependencies: [active, ghostAnim, ghost], scope: ghostWrapRef, revertOnUpdate: true },
  );

  const wash = washOverride ?? TONE_WASH[tone];
  const seed = tone.split("").reduce((acc, c) => acc * 31 + c.charCodeAt(0), 7);

  return (
    <section
      className={`relative flex h-full w-full flex-col overflow-hidden px-7 py-12 ${
        layout === "center" ? "justify-center" : "justify-start"
      }`}
      style={{ background: bgOverride ?? TONE_BG[tone], color: fgOverride ?? TONE_FG[tone] }}
    >
      {wash && (
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-full"
          style={{
            top: wash.top,
            left: wash.left,
            width: wash.size,
            height: wash.size,
            background: wash.mix,
            opacity: 0.35,
            filter: "blur(70px)",
          }}
        />
      )}
      <div className="grain-overlay" />
      <GlyphField tone={tone} seed={seed} />
      <div ref={ghostWrapRef} aria-hidden className="pointer-events-none absolute inset-0 select-none">
        {ghostAnim === "brackets" ? (
          <>
            <span
              ref={bracketLeftRef}
              className="absolute -bottom-16 -left-8 leading-none font-extrabold"
              style={{ fontSize: "16rem", opacity: 0.2 }}
            >
              {"{"}
            </span>
            <span
              ref={bracketRightRef}
              className="absolute -right-8 -bottom-16 leading-none font-extrabold"
              style={{ fontSize: "16rem", opacity: 0.2 }}
            >
              {"}"}
            </span>
          </>
        ) : (
          ghost && (
            <span
              ref={ghostRef}
              className="absolute -right-10 -bottom-16 leading-none font-extrabold"
              style={{ fontSize: "21rem", opacity: 0.19 }}
            >
              {ghost}
            </span>
          )
        )}
      </div>
      <div
        className={`relative z-10 w-full ${
          layout === "split" ? "flex flex-1 flex-col justify-center gap-16" : ""
        } ${layout === "top" ? "flex flex-1 flex-col justify-center" : ""}`}
      >
        {children}
      </div>
      <p className="absolute bottom-5 left-7 z-10 font-mono text-[10px] tracking-wide opacity-40">
        <span aria-hidden>$ </span>
        {receipt}
        <span
          aria-hidden
          className="ml-0.5 inline-block"
          style={{ animation: prefersReducedMotion() ? undefined : "cursor-blink 1.1s steps(1) infinite" }}
        >
          ▌
        </span>
      </p>
    </section>
  );
}

type RevealVariant = "pop" | "popStrong" | "impact" | "dramatic";

function Reveal({
  active,
  variant = "pop",
  children,
}: {
  active: boolean;
  variant?: RevealVariant;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useRef(prefersReducedMotion());

  useGSAP(
    () => {
      if (!ref.current) return;
      if (reduced.current) {
        gsap.set(ref.current, { opacity: 1, scale: 1, rotate: 0, y: 0 });
        return;
      }
      if (!active) {
        gsap.set(ref.current, {
          opacity: 0,
          scale: variant === "dramatic" ? 0.4 : variant === "popStrong" ? 0.55 : 0.78,
          rotate: 0,
          y: variant === "dramatic" ? 24 : 0,
        });
        return;
      }

      if (variant === "impact") {
        gsap
          .timeline()
          .fromTo(
            ref.current,
            { scale: 1.4, opacity: 0, rotate: -3 },
            { scale: 0.92, opacity: 1, rotate: 1.5, duration: 0.3, ease: "power2.out" },
          )
          .to(ref.current, { scale: 1.04, rotate: -1, duration: 0.18, ease: "power1.inOut" })
          .to(ref.current, { scale: 1, rotate: 0, duration: 0.22, ease: "power2.out" });
      } else if (variant === "dramatic") {
        gsap.fromTo(
          ref.current,
          { scale: 0.4, opacity: 0, rotate: -4, y: 24 },
          { scale: 1, opacity: 1, rotate: 0, y: 0, duration: 1.05, ease: "expo.out" },
        );
      } else if (variant === "popStrong") {
        gsap.fromTo(
          ref.current,
          { scale: 0.55, opacity: 0, rotate: -3 },
          { scale: 1, opacity: 1, rotate: 0, duration: 0.9, ease: "back.out(2.4)" },
        );
      } else {
        gsap.fromTo(
          ref.current,
          { scale: 0.78, opacity: 0, rotate: -2 },
          { scale: 1, opacity: 1, rotate: 0, duration: 0.85, ease: "back.out(1.7)" },
        );
      }
    },
    { dependencies: [active, variant], scope: ref, revertOnUpdate: true },
  );

  return <div ref={ref}>{children}</div>;
}

function IntroHeadline({ active, text }: { active: boolean; text: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const reduced = useRef(prefersReducedMotion());
  const words = text.split(" ");

  useGSAP(
    () => {
      if (!ref.current) return;
      const spans = ref.current.querySelectorAll<HTMLElement>("span");
      if (spans.length === 0) return;
      if (reduced.current) {
        gsap.set(spans, { opacity: 1, y: 0, rotate: 0 });
        return;
      }
      if (!active) {
        gsap.set(spans, { opacity: 0, y: 26, rotate: 5 });
        return;
      }
      gsap.fromTo(
        spans,
        { opacity: 0, y: 28, rotate: 6 },
        { opacity: 1, y: 0, rotate: 0, duration: 0.7, ease: "back.out(1.6)", stagger: 0.06 },
      );
    },
    { dependencies: [active], scope: ref, revertOnUpdate: true },
  );

  return (
    <h1 ref={ref} className="text-6xl leading-[0.96] font-extrabold tracking-tight">
      {words.map((w, i) => (
        <span key={i} className="mr-[0.22em] inline-block">
          {w}
        </span>
      ))}
    </h1>
  );
}

const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function BarChart({
  active,
  months,
  unitLabel,
}: {
  active: boolean;
  months: { month: string; conversationCount?: number }[];
  unitLabel: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useRef(prefersReducedMotion());
  const max = Math.max(...months.map((m) => m.conversationCount ?? 0), 1);
  const peakIndex = months.reduce(
    (best, m, i) => ((m.conversationCount ?? 0) > (months[best].conversationCount ?? 0) ? i : best),
    0,
  );

  useGSAP(
    () => {
      if (!ref.current) return;
      const bars = ref.current.querySelectorAll<HTMLElement>(".bar-fill");
      if (bars.length === 0) return;
      if (reduced.current) {
        gsap.set(bars, { scaleY: 1 });
        return;
      }
      if (!active) {
        gsap.set(bars, { scaleY: 0 });
        return;
      }
      gsap.fromTo(
        bars,
        { scaleY: 0 },
        {
          scaleY: 1,
          duration: 0.6,
          ease: "back.out(1.6)",
          stagger: 0.045,
          transformOrigin: "bottom",
        },
      );
    },
    { dependencies: [active], scope: ref, revertOnUpdate: true },
  );

  return (
    <div className="mt-8 w-full">
      <div
        ref={ref}
        className="relative flex h-[clamp(180px,34vh,280px)] w-full items-end gap-2 border-b border-current/25"
      >
        {[25, 50, 75].map((g) => (
          <div
            key={g}
            aria-hidden
            className="absolute inset-x-0 border-t border-dashed border-current/10"
            style={{ bottom: `${g}%` }}
          />
        ))}
        {months.map((m, i) => {
          const value = m.conversationCount ?? 0;
          const pct = Math.max(5, (value / max) * 100);
          const isPeak = i === peakIndex && value > 0;
          return (
            <div key={m.month} className="relative z-10 flex h-full flex-1 flex-col items-center justify-end gap-2">
              <span
                className="font-mono text-[9px] font-bold tabular-nums"
                style={{ opacity: isPeak ? 0.9 : value > 0 ? 0.35 : 0 }}
              >
                {value.toLocaleString()}
              </span>
              <div className="w-full" style={{ height: `${pct}%` }}>
                <div
                  className="bar-fill h-full w-full rounded-t-lg"
                  style={{
                    background: isPeak
                      ? "linear-gradient(to top, currentColor, color-mix(in srgb, currentColor 65%, white))"
                      : "currentColor",
                    opacity: isPeak ? 1 : 0.4,
                    transformOrigin: "bottom",
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex w-full gap-1.5">
        {months.map((m, i) => (
          <span
            key={m.month}
            className="flex-1 text-center font-mono text-[9px] opacity-45"
            style={{ fontWeight: i === peakIndex ? 700 : 400 }}
          >
            {MONTH_ABBR[Number(m.month.slice(5, 7)) - 1] ?? m.month.slice(5)}
          </span>
        ))}
      </div>
      <p className="mt-3 font-mono text-[10px] tracking-wide opacity-40">{unitLabel}</p>
    </div>
  );
}

/** A 12-month coverage ruler (Jan-Dec) with the real coverage percentage
 * filled in, instead of stating "~X% of the year" as plain text. */
function CoverageTimeline({ pct, active }: { pct: number; active: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useRef(prefersReducedMotion());
  const clamped = Math.max(0, Math.min(100, pct));

  useGSAP(
    () => {
      if (!ref.current) return;
      const fill = ref.current.querySelector<HTMLElement>(".coverage-fill");
      if (!fill) return;
      if (reduced.current) {
        gsap.set(fill, { scaleX: 1 });
        return;
      }
      if (!active) {
        gsap.set(fill, { scaleX: 0 });
        return;
      }
      gsap.fromTo(fill, { scaleX: 0 }, { scaleX: 1, duration: 1, ease: "power3.out", transformOrigin: "left" });
    },
    { dependencies: [active], scope: ref, revertOnUpdate: true },
  );

  return (
    <div ref={ref} className="mt-4">
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-current/15">
        <div
          className="coverage-fill h-full rounded-full"
          style={{ width: `${clamped}%`, background: "currentColor" }}
        />
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[9px] opacity-45">
        <span>Jan</span>
        <span>Dec</span>
      </div>
    </div>
  );
}

/** A plain sparkline from the same real monthly data as the bar-chart
 * card -- gives the total-conversations number a sense of its own shape
 * across the year instead of sitting alone with just a sentence. */
function MiniSparkline({
  months,
  active,
}: {
  months: { month: string; conversationCount?: number }[];
  active: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useRef(prefersReducedMotion());
  const max = Math.max(...months.map((m) => m.conversationCount ?? 0), 1);
  const peak = months.reduce(
    (best, m) => ((m.conversationCount ?? 0) > (best.conversationCount ?? 0) ? m : best),
    months[0],
  );

  useGSAP(
    () => {
      if (!ref.current) return;
      const bars = ref.current.querySelectorAll<HTMLElement>(".spark-fill");
      if (bars.length === 0) return;
      if (reduced.current) {
        gsap.set(bars, { scaleY: 1 });
        return;
      }
      if (!active) {
        gsap.set(bars, { scaleY: 0 });
        return;
      }
      gsap.fromTo(
        bars,
        { scaleY: 0 },
        { scaleY: 1, duration: 0.5, ease: "power2.out", stagger: 0.03, transformOrigin: "bottom" },
      );
    },
    { dependencies: [active], scope: ref, revertOnUpdate: true },
  );

  return (
    <div className="mt-8">
      <div ref={ref} className="flex h-28 items-end gap-1.5">
        {months.map((m) => {
          const isPeak = m.month === peak.month;
          return (
            <div
              key={m.month}
              className="flex-1"
              style={{ height: `${Math.max(10, ((m.conversationCount ?? 0) / max) * 100)}%` }}
            >
              <div
                className="spark-fill h-full w-full rounded-sm"
                style={{ background: "currentColor", opacity: isPeak ? 0.9 : 0.4 }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[11px] opacity-45">
        <span>{months[0]?.month}</span>
        <span>{months[months.length - 1]?.month}</span>
      </div>
      {peak.conversationCount != null && (
        <p className="mt-3 text-sm opacity-70">
          Busiest: <span className="font-bold">{peak.month}</span> with{" "}
          {peak.conversationCount.toLocaleString()} conversations.
        </p>
      )}
    </div>
  );
}

/** An elapsed-time ruler for the oldest-commit card -- a computed real
 * duration (now minus the real commit date) shown as a line instead of
 * another paragraph of prose. */
function Timeline({ active }: { active: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useRef(prefersReducedMotion());

  useGSAP(
    () => {
      if (!ref.current) return;
      const line = ref.current.querySelector<HTMLElement>(".timeline-fill");
      if (!line) return;
      if (reduced.current) {
        gsap.set(line, { scaleX: 1 });
        return;
      }
      if (!active) {
        gsap.set(line, { scaleX: 0 });
        return;
      }
      gsap.fromTo(line, { scaleX: 0 }, { scaleX: 1, duration: 1, ease: "power3.out", transformOrigin: "left" });
    },
    { dependencies: [active], scope: ref, revertOnUpdate: true },
  );

  return (
    <div ref={ref} className="mt-6">
      <div className="relative h-1 w-full rounded-full bg-current/15">
        <div className="timeline-fill absolute inset-y-0 left-0 w-full rounded-full bg-current/40" />
        <div className="absolute top-1/2 left-0 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-current" />
        <div className="absolute top-1/2 right-0 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-current opacity-50" />
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[9px] opacity-45">
        <span>then</span>
        <span>now</span>
      </div>
    </div>
  );
}

/** A real filling ring gauge for a 0-1 share -- used wherever a card was
 * just showing a percentage as plain text (coding share, kept/shipped
 * share), so the card has one real graphic object instead of only a
 * number. */
function RingStat({
  pct,
  active,
  size = 128,
  label,
}: {
  pct: number;
  active: boolean;
  size?: number;
  label?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<SVGCircleElement>(null);
  const reduced = useRef(prefersReducedMotion());
  const r = size / 2 - 9;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, pct));

  useGSAP(
    () => {
      if (!ringRef.current) return;
      if (reduced.current) {
        gsap.set(ringRef.current, { strokeDashoffset: c * (1 - clamped) });
        return;
      }
      if (!active) {
        gsap.set(ringRef.current, { strokeDashoffset: c });
        return;
      }
      gsap.fromTo(
        ringRef.current,
        { strokeDashoffset: c },
        { strokeDashoffset: c * (1 - clamped), duration: 1.1, ease: "power3.out" },
      );
    },
    { dependencies: [active, clamped], scope: wrapRef, revertOnUpdate: true },
  );

  return (
    <div ref={wrapRef} className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.15} strokeWidth={9} />
        <circle
          ref={ringRef}
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={9}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl leading-none font-extrabold">{Math.round(clamped * 100)}%</span>
        {label && <span className="mt-1 font-mono text-[9px] tracking-wide opacity-50">{label}</span>}
      </div>
    </div>
  );
}

/** A shade ramp of the card's own foreground color (not unrelated
 * hues) -- distinct enough to tell segments apart, but still reads as
 * "one color family" against that card's own background instead of a
 * rainbow that clashes with it. */
const SHADE_COLORS = [
  "currentColor",
  "color-mix(in srgb, currentColor 78%, white)",
  "color-mix(in srgb, currentColor 56%, white)",
  "color-mix(in srgb, currentColor 80%, black)",
  "color-mix(in srgb, currentColor 60%, black)",
  "color-mix(in srgb, currentColor 36%, white)",
];

/** A full-width proportional stacked bar for a language breakdown --
 * replaces thumbnail-sized tick marks with one real bar whose segment
 * widths are the actual shares. */
function LanguageBar({
  active,
  languages,
}: {
  active: boolean;
  languages: { name: string; share: number }[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useRef(prefersReducedMotion());

  useGSAP(
    () => {
      if (!ref.current) return;
      const segs = ref.current.querySelectorAll<HTMLElement>(".seg-fill");
      if (segs.length === 0) return;
      if (reduced.current) {
        gsap.set(segs, { scaleX: 1 });
        return;
      }
      if (!active) {
        gsap.set(segs, { scaleX: 0 });
        return;
      }
      gsap.fromTo(
        segs,
        { scaleX: 0 },
        { scaleX: 1, duration: 0.8, ease: "power3.out", stagger: 0.06, transformOrigin: "left" },
      );
    },
    { dependencies: [active], scope: ref, revertOnUpdate: true },
  );

  return (
    <div
      ref={ref}
      className="mt-5 flex h-4 w-full overflow-hidden rounded-full border border-current/20"
    >
      {languages.map((l, i) => (
        <div
          key={l.name}
          className="seg-fill h-full"
          style={{
            width: `${Math.max(2, l.share * 100)}%`,
            background: SHADE_COLORS[i % SHADE_COLORS.length],
          }}
        />
      ))}
    </div>
  );
}

/** A 24-hour radial clock built from the real commit-hour histogram --
 * each ray's length is the actual commit count at that hour, with the
 * 10pm-6am band picked out so the "late-night coder" claim is something
 * you can see, not just a stated percentage. */
function ActivityClock({
  active,
  hours,
  midnightShare,
  weekendShare,
  busiestDay,
  avgPerDay,
}: {
  active: boolean;
  hours: { hour: number; commits: number }[];
  midnightShare?: number;
  weekendShare?: number;
  busiestDay?: { date: string; commits: number };
  avgPerDay?: number;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const reduced = useRef(prefersReducedMotion());
  const byHour = Array.from({ length: 24 }, (_, h) => hours.find((x) => x.hour === h)?.commits ?? 0);
  const max = Math.max(...byHour, 1);
  const size = 196;
  const cx = size / 2;
  const cy = size / 2;
  const innerR = 24;
  const maxLen = 68;

  useGSAP(
    () => {
      if (!ref.current) return;
      const rays = ref.current.querySelectorAll<SVGLineElement>(".ray-fill");
      rays.forEach((ray) => {
        const len = Number(ray.dataset.len);
        if (reduced.current) {
          gsap.set(ray, { strokeDashoffset: 0 });
          return;
        }
        if (!active) {
          gsap.set(ray, { strokeDashoffset: len });
          return;
        }
      });
      if (reduced.current || !active) return;
      gsap.fromTo(
        rays,
        { strokeDashoffset: (_i: number, el: SVGLineElement) => Number(el.dataset.len) },
        { strokeDashoffset: 0, duration: 0.7, ease: "power2.out", stagger: 0.018 },
      );
    },
    { dependencies: [active], scope: ref, revertOnUpdate: true },
  );

  return (
    <div className="mt-6 flex flex-wrap items-center gap-6">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg ref={ref} width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
          <circle cx={cx} cy={cy} r={size / 2 - 4} fill="none" stroke="currentColor" strokeOpacity={0.15} />
          {byHour.map((count, h) => {
            const angle = (h / 24) * 2 * Math.PI;
            const dx = Math.sin(angle);
            const dy = -Math.cos(angle);
            const len = (count / max) * maxLen;
            const x1 = cx + innerR * dx;
            const y1 = cy + innerR * dy;
            const x2 = cx + (innerR + len) * dx;
            const y2 = cy + (innerR + len) * dy;
            const isLate = h >= 22 || h < 6;
            return (
              <line
                key={h}
                className="ray-fill"
                data-len={len}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="currentColor"
                strokeWidth={3}
                strokeLinecap="round"
                strokeOpacity={isLate ? 1 : 0.5}
                strokeDasharray={len}
                strokeDashoffset={len}
              />
            );
          })}
        </svg>
        <span className="absolute top-1.5 left-1/2 -translate-x-1/2 font-mono text-[8px] opacity-45">12a</span>
        <span className="absolute top-1/2 right-1 -translate-y-1/2 font-mono text-[8px] opacity-45">6a</span>
        <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 font-mono text-[8px] opacity-45">12p</span>
        <span className="absolute top-1/2 left-1 -translate-y-1/2 font-mono text-[8px] opacity-45">6p</span>
      </div>
      <div className="flex flex-col gap-4 font-mono">
        {midnightShare != null && (
          <div>
            <span className="text-2xl font-extrabold">{Math.round(midnightShare * 100)}%</span>
            <p className="text-xs opacity-50">10pm–6am commits</p>
          </div>
        )}
        {weekendShare != null && (
          <div>
            <span className="text-2xl font-extrabold">{Math.round(weekendShare * 100)}%</span>
            <p className="text-xs opacity-50">weekend commits</p>
          </div>
        )}
        {avgPerDay != null && (
          <div>
            <span className="text-2xl font-extrabold">{avgPerDay.toFixed(1)}</span>
            <p className="text-xs opacity-50">avg commits / active day</p>
          </div>
        )}
        {busiestDay && (
          <div>
            <span className="text-2xl font-extrabold">{busiestDay.commits}</span>
            <p className="text-xs opacity-50">
              commits on {new Date(busiestDay.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/** Ranked projects (#2 onward) as horizontal bars sized relative to the
 * #1 project's real line count, instead of a plain numbered list. */
function ProjectRankBars({
  active,
  projects,
  maxValue,
}: {
  active: boolean;
  projects: { name: string; linesAdded?: number }[];
  maxValue: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useRef(prefersReducedMotion());

  useGSAP(
    () => {
      if (!ref.current) return;
      const bars = ref.current.querySelectorAll<HTMLElement>(".rank-bar");
      if (bars.length === 0) return;
      if (reduced.current) {
        gsap.set(bars, { scaleX: 1 });
        return;
      }
      if (!active) {
        gsap.set(bars, { scaleX: 0 });
        return;
      }
      gsap.fromTo(
        bars,
        { scaleX: 0 },
        { scaleX: 1, duration: 0.6, ease: "power3.out", stagger: 0.08, transformOrigin: "left" },
      );
    },
    { dependencies: [active], scope: ref, revertOnUpdate: true },
  );

  return (
    <div ref={ref} className="mt-8 space-y-3 font-mono text-sm">
      {projects.map((p, i) => {
        const pct = Math.max(5, ((p.linesAdded ?? 0) / maxValue) * 100);
        return (
          <div key={p.name}>
            <div className="flex items-baseline justify-between gap-2 opacity-80">
              <span className="truncate">
                {i + 2}. {p.name}
              </span>
              <span className="shrink-0 opacity-60">{p.linesAdded?.toLocaleString()}</span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-current/10">
              <div
                className="rank-bar h-full rounded-full"
                style={{ width: `${pct}%`, background: "currentColor", opacity: 0.5 }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** A ranked list where each topic's real weight is drawn as a bar, not
 * just implied by font size -- chips alone collapsed into a plain list
 * once labels got long enough to wrap, losing the "cloud" effect entirely. */
function TopicsCloud({
  active,
  topics,
}: {
  active: boolean;
  topics: { label: string; weight?: number; confidence?: string }[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useRef(prefersReducedMotion());
  const shown = topics.slice(0, 8);
  const overflow = topics.length - shown.length;
  const effectiveWeight = (t: { weight?: number }, i: number) => t.weight ?? 1 - i / shown.length;
  const maxWeight = Math.max(...shown.map(effectiveWeight), 0.0001);

  useGSAP(
    () => {
      if (!ref.current) return;
      const bars = ref.current.querySelectorAll<HTMLElement>(".topic-bar");
      const rows = ref.current.querySelectorAll<HTMLElement>(".topic-row");
      if (bars.length === 0 || rows.length === 0) return;
      if (reduced.current) {
        gsap.set(bars, { scaleX: 1 });
        gsap.set(rows, { opacity: 1, x: 0 });
        return;
      }
      if (!active) {
        gsap.set(bars, { scaleX: 0 });
        gsap.set(rows, { opacity: 0, x: -16 });
        return;
      }
      gsap.fromTo(rows, { opacity: 0, x: -16 }, { opacity: 1, x: 0, duration: 0.5, stagger: 0.08, ease: "power2.out" });
      gsap.fromTo(
        bars,
        { scaleX: 0 },
        { scaleX: 1, duration: 0.6, stagger: 0.08, ease: "power3.out", transformOrigin: "left", delay: 0.1 },
      );
    },
    { dependencies: [active], scope: ref, revertOnUpdate: true },
  );

  return (
    <div ref={ref} className="mt-7 space-y-4">
      {shown.map((t, i) => {
        // Real data drives the bar even when weight isn't set: the AI's
        // own ranking order is itself a real signal (most-discussed
        // first), so rank still produces a true proportion instead of
        // every bar defaulting to one flat length.
        const w = t.weight ?? 1 - i / shown.length;
        const norm = Math.min(1, w / maxWeight);
        return (
          <div key={t.label} className="topic-row flex items-start gap-3">
            <span className="w-6 shrink-0 pt-0.5 font-mono text-sm font-bold opacity-45">
              {String(i + 1).padStart(2, "0")}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-base leading-snug font-bold">{t.label}</p>
                {t.confidence && (
                  <span className="shrink-0 font-mono text-[10px] tracking-wide opacity-40">
                    {t.confidence}
                  </span>
                )}
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-current/10">
                <div
                  className="topic-bar h-full rounded-full"
                  style={{ width: `${Math.max(8, norm * 100)}%`, background: "currentColor", opacity: 0.5 }}
                />
              </div>
            </div>
          </div>
        );
      })}
      {overflow > 0 && (
        <p className="pl-9 font-mono text-xs opacity-45">+{overflow} more, further down the list.</p>
      )}
    </div>
  );
}

function RoastLines({ active, lines }: { active: boolean; lines: string[] }) {
  const ref = useRef<HTMLUListElement>(null);
  const reduced = useRef(prefersReducedMotion());

  useGSAP(
    () => {
      if (!ref.current) return;
      const items = ref.current.querySelectorAll<HTMLElement>("li");
      if (items.length === 0) return;
      if (reduced.current) {
        gsap.set(items, { opacity: 1, scale: 1, rotate: 0 });
        return;
      }
      if (!active) {
        gsap.set(items, { opacity: 0, scale: 0.75, rotate: 0 });
        return;
      }
      items.forEach((item, i) => {
        gsap.fromTo(
          item,
          { opacity: 0, scale: 0.75, rotate: i % 2 ? 3 : -3 },
          {
            opacity: 1,
            scale: 1,
            rotate: 0,
            duration: 0.5,
            ease: "back.out(2.4)",
            delay: 0.12 * i,
          },
        );
      });
    },
    { dependencies: [active], scope: ref, revertOnUpdate: true },
  );

  return (
    <ul ref={ref} className="mt-6 space-y-4">
      {lines.map((line, i) => (
        <li key={line} className="flex gap-3">
          <span className="shrink-0 pt-1 font-mono text-xs tabular-nums opacity-40">
            {String(i + 1).padStart(2, "0")}
          </span>
          <p className="flex-1 border-l-2 border-current/20 pl-4 text-xl leading-snug font-bold">
            {line}
          </p>
        </li>
      ))}
    </ul>
  );
}

/** Shipped/ongoing/abandoned as real proportional bars rather than three
 * flat numbers -- the actual ratio (e.g. 85 vs 1 vs 3) becomes visible at
 * a glance instead of requiring the reader to compare digits. */
function ProjectStats({
  active,
  projects,
}: {
  active: boolean;
  projects: { shipped: number; ongoing: number; abandoned: number };
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useRef(prefersReducedMotion());
  const max = Math.max(projects.shipped, projects.ongoing, projects.abandoned, 1);
  const rows: { n: number; label: string; tone: "good" | "neutral" | "bad" }[] = [
    { n: projects.shipped, label: "✓ Shipped", tone: "good" },
    { n: projects.ongoing, label: "○ Ongoing", tone: "neutral" },
    { n: projects.abandoned, label: "✗ Abandoned", tone: "bad" },
  ];

  useGSAP(
    () => {
      if (!ref.current) return;
      const bars = ref.current.querySelectorAll<HTMLElement>(".verdict-bar");
      if (bars.length === 0) return;
      if (reduced.current) {
        gsap.set(bars, { scaleX: 1 });
        return;
      }
      if (!active) {
        gsap.set(bars, { scaleX: 0 });
        return;
      }
      gsap.fromTo(
        bars,
        { scaleX: 0 },
        { scaleX: 1, duration: 0.7, ease: "power3.out", stagger: 0.12, transformOrigin: "left" },
      );
    },
    { dependencies: [active], scope: ref, revertOnUpdate: true },
  );

  return (
    <div ref={ref} className="mt-8 space-y-7">
      {rows.map((r) => (
        <VerdictRow key={r.label} n={r.n} label={r.label} tone={r.tone} max={max} active={active} />
      ))}
    </div>
  );
}

function VerdictRow({
  n,
  label,
  tone,
  max,
  active,
}: {
  n: number;
  label: string;
  tone: "good" | "neutral" | "bad";
  max: number;
  active: boolean;
}) {
  const animated = useCountUp(n, active);
  const color =
    tone === "good" ? "var(--color-lime)" : tone === "bad" ? "rgba(255,246,233,0.5)" : "currentColor";
  return (
    <div>
      <div className="flex items-baseline justify-between font-mono text-sm opacity-70">
        <span>{label}</span>
        <span className="text-2xl font-extrabold" style={{ color }}>
          {animated}
        </span>
      </div>
      <div className="mt-2 h-4 w-full overflow-hidden rounded-full bg-current/10">
        <div
          className="verdict-bar h-full rounded-full"
          style={{
            width: `${Math.max(4, (n / max) * 100)}%`,
            background: color,
            opacity: tone === "neutral" ? 0.5 : 1,
          }}
        />
      </div>
    </div>
  );
}

/** A single 100%-wide stacked bar showing each item's real share of the
 * combined total -- reused for "share of lines shipped across top repos"
 * and "shipped vs ongoing vs abandoned," so a set of counts that would
 * otherwise just sit as separate numbers also reads as one proportion. */
/** A row of repeated pip marks for a "your number is N copies of X" scale
 * gimmick -- gives the multiplier an actual shape to look at instead of
 * sitting alone as a sentence, capped at a readable count with a "+more"
 * tail for very large multiples. */
function MultiplierPips({ active, multiple }: { active: boolean; multiple: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useRef(prefersReducedMotion());
  const shown = Math.min(24, Math.max(1, Math.round(multiple)));
  const overflow = Math.round(multiple) - shown;

  useGSAP(
    () => {
      if (!ref.current) return;
      const pips = ref.current.querySelectorAll<HTMLElement>(".pip");
      if (pips.length === 0) return;
      if (reduced.current) {
        gsap.set(pips, { scale: 1, opacity: 1 });
        return;
      }
      if (!active) {
        gsap.set(pips, { scale: 0, opacity: 0 });
        return;
      }
      gsap.fromTo(
        pips,
        { scale: 0, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.4, stagger: 0.03, ease: "back.out(2.2)" },
      );
    },
    { dependencies: [active, shown], scope: ref, revertOnUpdate: true },
  );

  return (
    <div ref={ref} className="mt-6 flex flex-wrap gap-2">
      {Array.from({ length: shown }, (_, i) => (
        <span
          key={i}
          className="pip block h-8 w-5 rounded-sm"
          style={{ background: "currentColor", opacity: 0.55 }}
        />
      ))}
      {overflow > 0 && (
        <span className="flex h-8 items-center px-2 font-mono text-sm opacity-50">+{overflow} more</span>
      )}
    </div>
  );
}

/** A 12-cell month-intensity strip, reusing the same real monthly commit
 * counts as the bar-chart card but styled as flat GitHub-style squares
 * instead of bars -- a different look for the same real data, paired here
 * with the real GitHub contribution total rather than repeating the
 * earlier chart. */
function MonthHeatmap({
  active,
  months,
}: {
  active: boolean;
  months: { month: string; conversationCount?: number }[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useRef(prefersReducedMotion());
  const max = Math.max(...months.map((m) => m.conversationCount ?? 0), 1);

  useGSAP(
    () => {
      if (!ref.current) return;
      const cells = ref.current.querySelectorAll<HTMLElement>(".heat-cell");
      if (cells.length === 0) return;
      if (reduced.current) {
        gsap.set(cells, { scale: 1, opacity: 1 });
        return;
      }
      if (!active) {
        gsap.set(cells, { scale: 0.4, opacity: 0 });
        return;
      }
      gsap.fromTo(
        cells,
        { scale: 0.4, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.35, stagger: 0.03, ease: "back.out(2)" },
      );
    },
    { dependencies: [active], scope: ref, revertOnUpdate: true },
  );

  return (
    <div ref={ref} className="mt-6 flex gap-1.5">
      {months.map((m) => {
        const count = m.conversationCount ?? 0;
        // A linear scale makes one busy month swamp the rest into the same
        // near-invisible floor. Square-root compression plus discrete
        // steps (closer to GitHub's own 5-level contribution shading)
        // keeps quieter months visibly different from each other instead
        // of all reading as one flat color.
        const ratio = count === 0 ? 0 : Math.sqrt(count / max);
        const level = ratio === 0 ? 0 : ratio < 0.3 ? 1 : ratio < 0.55 ? 2 : ratio < 0.8 ? 3 : 4;
        const opacity = [0.08, 0.3, 0.5, 0.72, 1][level];
        return (
          <div
            key={m.month}
            className="heat-cell h-8 w-8 rounded-md"
            style={{ background: "currentColor", opacity }}
            title={`${m.month}: ${count}`}
          />
        );
      })}
    </div>
  );
}

function ShareBar({
  active,
  items,
  label,
  colors,
}: {
  active: boolean;
  items: { name: string; value: number }[];
  label: string;
  colors?: string[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useRef(prefersReducedMotion());
  const total = items.reduce((s, i) => s + i.value, 0) || 1;
  const palette = colors ?? SHADE_COLORS;

  useGSAP(
    () => {
      if (!ref.current) return;
      const segs = ref.current.querySelectorAll<HTMLElement>(".share-seg");
      if (segs.length === 0) return;
      if (reduced.current) {
        gsap.set(segs, { scaleX: 1 });
        return;
      }
      if (!active) {
        gsap.set(segs, { scaleX: 0 });
        return;
      }
      gsap.fromTo(
        segs,
        { scaleX: 0 },
        { scaleX: 1, duration: 0.8, ease: "power3.out", stagger: 0.07, transformOrigin: "left" },
      );
    },
    { dependencies: [active], scope: ref, revertOnUpdate: true },
  );

  return (
    <div className="mt-8">
      <p className="font-mono text-[10px] tracking-wide opacity-45">{label}</p>
      <div
        ref={ref}
        className="mt-2 flex h-6 w-full overflow-hidden rounded-full border border-current/20"
      >
        {items.map((it, i) => (
          <div
            key={it.name}
            className="share-seg h-full"
            style={{
              width: `${Math.max(1.5, (it.value / total) * 100)}%`,
              background: palette[i % palette.length],
            }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] opacity-55">
        {items.map((it, i) => (
          <span key={it.name} className="flex items-center gap-1">
            <span
              className="h-2 w-2 rounded-sm"
              style={{ background: palette[i % palette.length] }}
            />
            {it.name}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Full archetype redesign: a badge/crest leads (the one real emblem in
 * the deck), the composed name reads as one flowing headline instead of
 * separate tiles, each word's real evidence becomes a labeled line below
 * it, and the runner-up archetype (a real second-place score from the
 * same scoring engine, not a fabricated comparison) appears as a footer
 * line when the data has one. */
function ArchetypeBadge({
  active,
  label,
  words,
  evidence,
  secondary,
}: {
  active: boolean;
  label: string;
  words: string[];
  evidence: string[];
  secondary?: { archetype: string; score: number };
}) {
  const badgeRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLParagraphElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const reduced = useRef(prefersReducedMotion());
  const initial = words[0]?.[0]?.toUpperCase() ?? "?";

  useGSAP(
    () => {
      if (!badgeRef.current || !titleRef.current || !listRef.current) return;
      const rows = listRef.current.querySelectorAll<HTMLElement>("li");
      const hasRows = rows.length > 0;
      if (reduced.current) {
        gsap.set(badgeRef.current, { opacity: 1, scale: 1, rotate: 0 });
        gsap.set(titleRef.current, { opacity: 1, y: 0 });
        if (hasRows) gsap.set(rows, { opacity: 1, x: 0 });
        return;
      }
      if (!active) {
        gsap.set(badgeRef.current, { opacity: 0, scale: 0.4, rotate: -20 });
        gsap.set(titleRef.current, { opacity: 0, y: 14 });
        if (hasRows) gsap.set(rows, { opacity: 0, x: -14 });
        return;
      }
      const tl = gsap
        .timeline()
        .fromTo(
          badgeRef.current,
          { opacity: 0, scale: 0.4, rotate: -20 },
          { opacity: 1, scale: 1, rotate: 0, duration: 0.7, ease: "back.out(2.4)" },
        )
        .fromTo(
          titleRef.current,
          { opacity: 0, y: 14 },
          { opacity: 1, y: 0, duration: 0.5, ease: "power2.out" },
          "-=0.35",
        );
      if (hasRows) {
        tl.fromTo(
          rows,
          { opacity: 0, x: -14 },
          { opacity: 1, x: 0, duration: 0.4, ease: "power2.out", stagger: 0.08 },
          "-=0.2",
        );
      }
    },
    { dependencies: [active, words.join("|")], scope: badgeRef, revertOnUpdate: true },
  );

  return (
    <>
      <div className="flex items-center gap-4">
        <div
          ref={badgeRef}
          className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-2 border-current/40"
        >
          <span className="text-3xl leading-none font-extrabold">{initial}</span>
        </div>
        <div>
          <p className="text-sm opacity-60">{label}</p>
          <p ref={titleRef} className="text-3xl leading-tight font-extrabold">
            {words.join(" ")}
          </p>
        </div>
      </div>
      <ul ref={listRef} className="mt-5 space-y-2">
        {words.map(
          (w, i) =>
            evidence[i] && (
              <li key={`${w}-${i}`} className="flex gap-2 font-mono text-xs opacity-70">
                <span className="shrink-0 font-extrabold opacity-100">{w}:</span>
                <span>{evidence[i]}</span>
              </li>
            ),
        )}
      </ul>
      {secondary && (
        <p className="mt-4 font-mono text-xs opacity-50">
          runner-up: {secondary.archetype} ({Math.round(secondary.score * 100)}% match)
        </p>
      )}
    </>
  );
}

const DEVINDESPAIR_URL =
  (import.meta.env.VITE_DEVINDESPAIR_URL as string | undefined) ?? "https://devindespair.com/wraps/new";

async function publishToDevindespair(data: Wrapped): Promise<string> {
  // The wrap travels as a URL hash fragment, never a query string or a
  // request body -- a fragment never leaves the browser, so this is still
  // only the client handing its own data to itself in a new tab, pre-filled
  // and ready to go instead of requiring a manual clipboard paste.
  const encoded = encodeURIComponent(JSON.stringify(data));
  window.open(`${DEVINDESPAIR_URL}#data=${encoded}`, "_blank", "noopener,noreferrer");
  return "Opened — log in there to publish";
}

function ShareActions({
  active,
  onDownload,
  onPublish,
  isRoast,
}: {
  active: boolean;
  onDownload: () => void;
  onPublish: () => Promise<string>;
  isRoast: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useRef(prefersReducedMotion());
  const [publishLabel, setPublishLabel] = useState<string | null>(null);

  async function handlePublish() {
    try {
      const msg = await onPublish();
      setPublishLabel(msg);
    } catch {
      setPublishLabel("Couldn't copy — try the download button instead");
    }
    window.setTimeout(() => setPublishLabel(null), 4000);
  }

  useGSAP(
    () => {
      if (!ref.current) return;
      const btns = ref.current.querySelectorAll<HTMLElement>("a, button");
      if (btns.length === 0) return;
      if (reduced.current) {
        gsap.set(btns, { opacity: 1, y: 0 });
        return;
      }
      if (!active) {
        gsap.set(btns, { opacity: 0, y: 22 });
        return;
      }
      gsap.fromTo(
        btns,
        { opacity: 0, y: 22 },
        { opacity: 1, y: 0, duration: 0.55, ease: "power3.out", stagger: 0.1, delay: 0.25 },
      );
    },
    { dependencies: [active], scope: ref, revertOnUpdate: true },
  );

  return (
    <div ref={ref} className="mt-12 flex flex-col gap-3">
      <button
        onClick={onDownload}
        className="rounded-full bg-ink px-6 py-3 font-bold text-paper transition hover:opacity-85"
      >
        {isRoast ? "Download the evidence" : "Download image"}
      </button>
      <button
        onClick={handlePublish}
        className="rounded-full border border-current/40 px-6 py-3 font-bold transition hover:border-current/70"
      >
        {publishLabel ?? (isRoast ? "Publish it. Let them see." : "Publish to devindespair")}
      </button>
    </div>
  );
}

function BigNumber({
  value,
  active,
}: {
  value: string | number;
  active: boolean;
}) {
  const numeric = typeof value === "number" ? value : Number(value);
  const isNumeric = !Number.isNaN(numeric);
  const animated = useCountUp(isNumeric ? numeric : 0, active && isNumeric);
  const display = isNumeric ? animated.toLocaleString() : String(value);
  // A fixed 7xl works for a 3-4 digit stat but clips a billion-plus npm
  // download count at mobile widths -- step the size down by how many
  // characters actually need to fit instead of one size for every number.
  const sizeClass =
    display.length > 12
      ? "text-4xl"
      : display.length > 9
        ? "text-5xl"
        : display.length > 6
          ? "text-6xl"
          : "text-7xl";

  return (
    <p className={`mt-2 ${sizeClass} leading-none font-extrabold break-words`}>
      {display}
    </p>
  );
}

function Confidence({ c }: { c?: string }) {
  if (!c || c === "high") return null;
  return <p className="mt-3 font-mono text-xs opacity-40">({c})</p>;
}

function EvidenceRow({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <li className="flex flex-col gap-1 py-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="shrink-0 opacity-50">{label}</span>
        <span className="text-right font-bold">{value}</span>
      </div>
      {detail && <p className="truncate text-xs opacity-45" title={detail}>"{detail}"</p>}
    </li>
  );
}

