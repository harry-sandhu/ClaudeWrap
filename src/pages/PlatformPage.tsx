import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getPlatform } from "../data/platforms";

export default function PlatformPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const platform = getPlatform(id ?? "");
  const [copied, setCopied] = useState(false);

  if (!platform) {
    return (
      <div className="px-6 py-16 text-center">
        <p className="text-white/70">Unknown platform.</p>
        <Link to="/" className="text-amber-400 underline">
          Back home
        </Link>
      </div>
    );
  }

  const handleCopy = async () => {
    await navigator.clipboard.writeText(platform.prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen px-6 py-14 sm:px-10">
      <div className="mx-auto max-w-3xl">
        <Link to="/" className="text-sm text-white/40 hover:text-white/70">
          ← back
        </Link>

        <h1 className="mt-4 text-3xl font-black text-white">
          {platform.name} Wrapped
        </h1>
        <p className="mt-2 text-white/60">{platform.capabilitySummary}</p>

        <div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-4">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-white/40">
            Before you start, know this
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-white/70">
            {platform.limitations.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>

        <div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-white/60">
          Nothing you do on this page sends anything anywhere. Copy the
          prompt below, paste it into {platform.name} yourself, and when
          you're done, come back and paste the result on the next page —
          that paste also stays in your browser unless you explicitly choose
          to share it later.
        </div>

        <div className="mt-8">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-white/40">
              The prompt
            </h2>
            <button
              onClick={handleCopy}
              className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-black transition hover:bg-amber-300"
            >
              {copied ? "Copied!" : "Copy prompt"}
            </button>
          </div>
          <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-black/40 p-4 text-xs text-white/80">
            {platform.prompt}
          </pre>
        </div>

        <button
          onClick={() => navigate(`/paste/${platform.id}`)}
          className="mt-10 w-full rounded-xl border border-white/20 py-3 font-semibold text-white transition hover:border-amber-400 hover:text-amber-300"
        >
          I ran it — paste the result →
        </button>
      </div>
    </div>
  );
}
