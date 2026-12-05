import { Link } from "react-router-dom";
import { platforms } from "../data/platforms";

export default function Home() {
  const roastPlatforms = platforms.filter((p) => p.tone === "roast");
  const universalPlatforms = platforms.filter((p) => p.tone === "universal");

  return (
    <div className="min-h-screen px-6 py-16 sm:px-10">
      <div className="mx-auto max-w-5xl">
        <header className="mb-14 text-center">
          <p className="mb-3 text-sm font-medium uppercase tracking-[0.2em] text-amber-400">
            Open source · no account · nothing uploaded
          </p>
          <h1 className="text-4xl font-black tracking-tight sm:text-6xl">
            Your year with AI,{" "}
            <span className="text-amber-400">wrapped.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-white/60">
            Pick what you use. Copy a prompt, run it where you already talk to
            your AI, paste the result back here. We never see your raw
            conversations — only the recap you choose to paste in.
          </p>
        </header>

        <section className="mb-12">
          <h2 className="mb-1 text-xl font-bold text-white">
            Developer tools — the roast edition
          </h2>
          <p className="mb-5 text-sm text-white/50">
            Slop generated vs. shipped, projects abandoned, money burned. No
            mercy, only real numbers.
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {roastPlatforms.map((p) => (
              <PlatformCard key={p.id} id={p.id} name={p.name} tagline={p.tagline} roast />
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-1 text-xl font-bold text-white">
            Everyone else
          </h2>
          <p className="mb-5 text-sm text-white/50">
            The warmer, universal recap for general-purpose chat.
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {universalPlatforms.map((p) => (
              <PlatformCard key={p.id} id={p.id} name={p.name} tagline={p.tagline} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function PlatformCard({
  id,
  name,
  tagline,
  roast,
}: {
  id: string;
  name: string;
  tagline: string;
  roast?: boolean;
}) {
  return (
    <Link
      to={`/platform/${id}`}
      className={`group block rounded-2xl border p-5 transition-colors ${
        roast
          ? "border-amber-500/20 bg-amber-500/5 hover:border-amber-400/50 hover:bg-amber-500/10"
          : "border-white/10 bg-white/5 hover:border-white/30 hover:bg-white/10"
      }`}
    >
      <h3 className="text-lg font-bold text-white group-hover:text-amber-300">
        {name}
      </h3>
      <p className="mt-1 text-sm text-white/50">{tagline}</p>
    </Link>
  );
}
