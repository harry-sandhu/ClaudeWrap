import { useEffect, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { Wrapped } from "../schema/wrapped";
import { parseWrapped } from "../schema/wrapped";
import { downloadShareCard } from "../lib/shareCard";
import { useCountUp } from "../lib/useCountUp";
import StoryDeck from "../components/StoryDeck";

export default function WrappedView() {
  const [searchParams] = useSearchParams();
  const [data, setData] = useState<Wrapped | null>(null);
  const [missing, setMissing] = useState(false);
  const [loadError, setLoadError] = useState<string[] | null>(null);

  useEffect(() => {
    if (searchParams.get("local") === "1") {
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
          setLoadError([
            "Couldn't load public/my-wrapped.json. Make sure SETUP_PROMPT.md's local flow wrote it there, and that the dev server has restarted since.",
          ]);
        });
      return;
    }

    const raw = sessionStorage.getItem("wrapped-data");
    if (!raw) {
      setMissing(true);
      return;
    }
    setData(JSON.parse(raw) as Wrapped);
  }, [searchParams]);

  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-white/70">Couldn't load your local Wrapped:</p>
        <ul className="max-w-md list-disc space-y-1 pl-5 text-left text-sm text-red-300">
          {loadError.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
        <Link to="/" className="text-amber-400 underline">
          Start over
        </Link>
      </div>
    );
  }

  if (missing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-white/70">No wrapped data found in this session.</p>
        <Link to="/" className="text-amber-400 underline">
          Start over
        </Link>
      </div>
    );
  }

  if (!data) return null;

  const isRoast = Boolean(data.roastProfile?.available);
  const accent = isRoast ? "text-amber-400" : "text-sky-400";
  const accentBorder = isRoast ? "border-amber-500/30" : "border-sky-500/30";

  const slides: ((active: boolean) => ReactNode)[] = [];

  slides.push((active) => (
    <Card active={active}>
      <p className={`text-sm font-semibold uppercase tracking-[0.2em] ${accent}`}>
        {data.meta.year} Wrapped
      </p>
      <h1 className="mt-4 text-4xl font-black sm:text-6xl">
        {isRoast ? "Let's see the damage." : "Your year, recapped."}
      </h1>
      <p className="mt-4 max-w-md text-white/50">
        Coverage: {data.dataCoverage.overallConfidence} confidence
        {data.dataCoverage.coveragePercentOfYear != null &&
          ` · ~${data.dataCoverage.coveragePercentOfYear}% of the year`}
      </p>
      {data.dataCoverage.limitations.length > 0 && (
        <ul className="mt-3 max-w-md space-y-1 text-xs text-white/35">
          {data.dataCoverage.limitations.map((l) => (
            <li key={l}>⚠ {l}</li>
          ))}
        </ul>
      )}
    </Card>
  ));

  if (data.stats?.totalConversations) {
    const tc = data.stats.totalConversations;
    slides.push((active) => (
      <Card active={active}>
        <Label accent={accent}>Total conversations</Label>
        <BigNumber value={tc.value} active={active} />
        <Confidence c={tc.confidence} />
      </Card>
    ));
  }

  if (data.topics.length > 0) {
    slides.push((active) => (
      <Card active={active}>
        <Label accent={accent}>What you talked about</Label>
        <ul className="mt-4 space-y-2">
          {data.topics.slice(0, 8).map((t, i) => (
            <li
              key={t.label}
              className="text-lg text-white/80 transition-all duration-500"
              style={{
                transitionDelay: active ? `${150 + i * 80}ms` : "0ms",
                opacity: active ? 1 : 0,
                transform: active ? "translateY(0)" : "translateY(8px)",
              }}
            >
              {t.label}
            </li>
          ))}
        </ul>
      </Card>
    ));
  }

  if (data.codingProfile) {
    const cp = data.codingProfile;
    slides.push((active) => (
      <Card active={active}>
        <Label accent={accent}>Coding profile</Label>
        <p className="mt-4 text-2xl font-bold">
          {Math.round((cp.codingVsNonCodingShare ?? 0) * 100)}% of it was code
        </p>
        <ul className="mt-4 space-y-1">
          {cp.languages.slice(0, 6).map((l) => (
            <li key={l.name} className="text-white/70">
              {l.name} — {Math.round(l.share * 100)}%
            </li>
          ))}
        </ul>
      </Card>
    ));
  }

  if (isRoast && data.roastProfile) {
    const rp = data.roastProfile;
    slides.push((active) => (
      <Card active={active} roast>
        <Label accent={accent}>The slop report</Label>
        <p className="mt-4 text-2xl font-bold">
          {rp.slop?.generatedVolumeEstimate ?? "A lot."}
        </p>
        {rp.slop?.keptOrShippedShare != null && (
          <p className="mt-2 text-white/60">
            Only {Math.round(rp.slop.keptOrShippedShare * 100)}% of it actually
            survived.
          </p>
        )}
        <Confidence c={rp.slop?.confidence} />
      </Card>
    ));

    if (rp.projects) {
      const projects = rp.projects;
      slides.push((active) => (
        <Card active={active} roast>
          <Label accent={accent}>Projects: the verdict</Label>
          <div className="mt-4 grid grid-cols-3 gap-4 text-center">
            <Stat n={projects.shipped} label="Shipped" good active={active} />
            <Stat n={projects.ongoing} label="Ongoing" active={active} />
            <Stat n={projects.abandoned} label="Abandoned" bad active={active} />
          </div>
          {projects.abandonedExamples.length > 0 && (
            <ul className="mt-6 space-y-1 text-sm text-white/40">
              {projects.abandonedExamples.map((p) => (
                <li key={p}>💀 {p}</li>
              ))}
            </ul>
          )}
        </Card>
      ));
    }

    if (rp.roastLines.length > 0) {
      slides.push((active) => (
        <Card active={active} roast>
          <Label accent={accent}>The roast</Label>
          <ul className="mt-4 space-y-4">
            {rp.roastLines.map((line, i) => (
              <li
                key={line}
                className="text-xl font-semibold text-white/90 transition-all duration-500"
                style={{
                  transitionDelay: active ? `${200 + i * 150}ms` : "0ms",
                  opacity: active ? 1 : 0,
                  transform: active ? "scale(1)" : "scale(0.92)",
                }}
              >
                "{line}"
              </li>
            ))}
          </ul>
        </Card>
      ));
    }
  }

  if (data.insights?.personalityArchetype) {
    const arch = data.insights.personalityArchetype;
    slides.push((active) => (
      <Card active={active}>
        <Label accent={accent}>Your archetype</Label>
        <h2 className="mt-4 text-3xl font-black">{arch.label}</h2>
        <p className="mt-3 max-w-md text-white/60">{arch.description}</p>
      </Card>
    ));
  }

  if (data.shareableHighlights.length > 0) {
    const highlight = data.shareableHighlights[0];
    slides.push((active) => (
      <Card active={active} className={accentBorder}>
        <Label accent={accent}>Share this</Label>
        <h2 className="mt-4 text-3xl font-black">{highlight.headline}</h2>
        {highlight.subtext && (
          <p className="mt-2 text-white/60">{highlight.subtext}</p>
        )}
        <div className="mt-10 flex gap-3">
          <button
            onClick={() => downloadShareCard(data)}
            className="rounded-xl bg-amber-400 px-6 py-3 font-bold text-black transition hover:bg-amber-300"
          >
            Download image
          </button>
          <Link
            to="/"
            className="inline-block rounded-xl border border-white/20 px-6 py-3 font-semibold hover:border-amber-400 hover:text-amber-300"
          >
            Make another
          </Link>
        </div>
      </Card>
    ));
  }

  return <StoryDeck slides={slides} />;
}

function Card({
  children,
  roast,
  active,
  className = "",
}: {
  children: React.ReactNode;
  roast?: boolean;
  active: boolean;
  className?: string;
}) {
  return (
    <section
      className={`flex h-full w-full flex-col items-center justify-center px-6 text-center ${
        roast ? "bg-gradient-to-b from-amber-950/40 to-black" : ""
      } ${className}`}
    >
      <div
        className="max-w-xl transition-all duration-700 ease-out"
        style={{
          opacity: active ? 1 : 0,
          transform: active ? "translateY(0) scale(1)" : "translateY(18px) scale(0.97)",
        }}
      >
        {children}
      </div>
    </section>
  );
}

function Label({ children, accent }: { children: React.ReactNode; accent: string }) {
  return (
    <p className={`text-sm font-semibold uppercase tracking-[0.2em] ${accent}`}>
      {children}
    </p>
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

  return (
    <p className="mt-4 text-6xl font-black sm:text-8xl">
      {isNumeric ? animated.toLocaleString() : String(value)}
    </p>
  );
}

function Confidence({ c }: { c?: string }) {
  if (!c || c === "high") return null;
  return <p className="mt-2 text-xs text-white/30">({c})</p>;
}

function Stat({
  n,
  label,
  good,
  bad,
  active,
}: {
  n: number;
  label: string;
  good?: boolean;
  bad?: boolean;
  active: boolean;
}) {
  const animated = useCountUp(n, active);
  return (
    <div>
      <p
        className={`text-4xl font-black ${
          good ? "text-emerald-400" : bad ? "text-red-400" : "text-white"
        }`}
      >
        {animated}
      </p>
      <p className="mt-1 text-xs uppercase tracking-wide text-white/40">{label}</p>
    </div>
  );
}
