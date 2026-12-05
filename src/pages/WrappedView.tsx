import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { Wrapped } from "../schema/wrapped";
import { parseWrapped } from "../schema/wrapped";
import { downloadShareCard } from "../lib/shareCard";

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

  return (
    <div className="snap-y snap-mandatory overflow-y-scroll" style={{ height: "100vh" }}>
      <Card>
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

      {data.stats?.totalConversations && (
        <Card>
          <Label accent={accent}>Total conversations</Label>
          <BigNumber>{String(data.stats.totalConversations.value)}</BigNumber>
          <Confidence c={data.stats.totalConversations.confidence} />
        </Card>
      )}

      {data.topics.length > 0 && (
        <Card>
          <Label accent={accent}>What you talked about</Label>
          <ul className="mt-4 space-y-2">
            {data.topics.slice(0, 8).map((t) => (
              <li key={t.label} className="text-lg text-white/80">
                {t.label}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {data.codingProfile && (
        <Card>
          <Label accent={accent}>Coding profile</Label>
          <p className="mt-4 text-2xl font-bold">
            {Math.round((data.codingProfile.codingVsNonCodingShare ?? 0) * 100)}%
            of it was code
          </p>
          <ul className="mt-4 space-y-1">
            {data.codingProfile.languages.slice(0, 6).map((l) => (
              <li key={l.name} className="text-white/70">
                {l.name} — {Math.round(l.share * 100)}%
              </li>
            ))}
          </ul>
        </Card>
      )}

      {isRoast && data.roastProfile && (
        <>
          <Card roast>
            <Label accent={accent}>The slop report</Label>
            <p className="mt-4 text-2xl font-bold">
              {data.roastProfile.slop?.generatedVolumeEstimate ?? "A lot."}
            </p>
            {data.roastProfile.slop?.keptOrShippedShare != null && (
              <p className="mt-2 text-white/60">
                Only {Math.round(data.roastProfile.slop.keptOrShippedShare * 100)}
                % of it actually survived.
              </p>
            )}
            <Confidence c={data.roastProfile.slop?.confidence} />
          </Card>

          {data.roastProfile.projects && (
            <Card roast>
              <Label accent={accent}>Projects: the verdict</Label>
              <div className="mt-4 grid grid-cols-3 gap-4 text-center">
                <Stat n={data.roastProfile.projects.shipped} label="Shipped" good />
                <Stat n={data.roastProfile.projects.ongoing} label="Ongoing" />
                <Stat n={data.roastProfile.projects.abandoned} label="Abandoned" bad />
              </div>
              {data.roastProfile.projects.abandonedExamples.length > 0 && (
                <ul className="mt-6 space-y-1 text-sm text-white/40">
                  {data.roastProfile.projects.abandonedExamples.map((p) => (
                    <li key={p}>💀 {p}</li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          {data.roastProfile.roastLines.length > 0 && (
            <Card roast>
              <Label accent={accent}>The roast</Label>
              <ul className="mt-4 space-y-4">
                {data.roastProfile.roastLines.map((line) => (
                  <li key={line} className="text-xl font-semibold text-white/90">
                    "{line}"
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      {data.insights?.personalityArchetype && (
        <Card>
          <Label accent={accent}>Your archetype</Label>
          <h2 className="mt-4 text-3xl font-black">
            {data.insights.personalityArchetype.label}
          </h2>
          <p className="mt-3 max-w-md text-white/60">
            {data.insights.personalityArchetype.description}
          </p>
        </Card>
      )}

      {data.shareableHighlights.length > 0 && (
        <Card className={accentBorder}>
          <Label accent={accent}>Share this</Label>
          <h2 className="mt-4 text-3xl font-black">
            {data.shareableHighlights[0].headline}
          </h2>
          {data.shareableHighlights[0].subtext && (
            <p className="mt-2 text-white/60">
              {data.shareableHighlights[0].subtext}
            </p>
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
      )}
    </div>
  );
}

function Card({
  children,
  roast,
  className = "",
}: {
  children: React.ReactNode;
  roast?: boolean;
  className?: string;
}) {
  return (
    <section
      className={`snap-start flex min-h-screen w-full flex-col items-center justify-center px-6 text-center ${
        roast ? "bg-gradient-to-b from-amber-950/40 to-black" : ""
      } ${className}`}
    >
      <div className="max-w-xl">{children}</div>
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

function BigNumber({ children }: { children: React.ReactNode }) {
  return <p className="mt-4 text-6xl font-black sm:text-8xl">{children}</p>;
}

function Confidence({ c }: { c?: string }) {
  if (!c || c === "high") return null;
  return <p className="mt-2 text-xs text-white/30">({c})</p>;
}

function Stat({ n, label, good, bad }: { n: number; label: string; good?: boolean; bad?: boolean }) {
  return (
    <div>
      <p
        className={`text-4xl font-black ${
          good ? "text-emerald-400" : bad ? "text-red-400" : "text-white"
        }`}
      >
        {n}
      </p>
      <p className="mt-1 text-xs uppercase tracking-wide text-white/40">{label}</p>
    </div>
  );
}
