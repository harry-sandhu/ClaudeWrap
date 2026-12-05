import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { parseWrapped } from "../schema/wrapped";
import { getPlatform } from "../data/platforms";

export default function PasteIn() {
  const { id } = useParams();
  const platform = getPlatform(id ?? "");
  const navigate = useNavigate();
  const [raw, setRaw] = useState("");
  const [errors, setErrors] = useState<string[]>([]);

  const handleSubmit = () => {
    const result = parseWrapped(raw.trim());
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    sessionStorage.setItem("wrapped-data", JSON.stringify(result.data));
    navigate("/wrapped");
  };

  return (
    <div className="min-h-screen px-6 py-14 sm:px-10">
      <div className="mx-auto max-w-2xl">
        <Link
          to={id ? `/platform/${id}` : "/"}
          className="text-sm text-white/40 hover:text-white/70"
        >
          ← back
        </Link>

        <h1 className="mt-4 text-3xl font-black text-white">
          Paste your {platform?.name ?? ""} result
        </h1>
        <p className="mt-2 text-white/60">
          Paste the full JSON code block the AI gave you. This stays in your
          browser — nothing is sent to a server on this page.
        </p>

        <textarea
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          placeholder="{ ...paste the JSON block here... }"
          className="mt-6 h-72 w-full rounded-xl border border-white/10 bg-black/40 p-4 font-mono text-xs text-white/80 outline-none focus:border-amber-400"
        />

        {errors.length > 0 && (
          <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4">
            <p className="mb-2 text-sm font-semibold text-red-300">
              Couldn't validate that:
            </p>
            <ul className="list-disc space-y-1 pl-5 text-sm text-red-200">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={raw.trim().length === 0}
          className="mt-6 w-full rounded-xl bg-amber-400 py-3 font-bold text-black transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-30"
        >
          Show my wrapped
        </button>
      </div>
    </div>
  );
}
