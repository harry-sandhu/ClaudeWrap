import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

const AUTOPLAY_MS = 6000;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export interface StoryDeckProps {
  slides: ((active: boolean) => ReactNode)[];
}

export default function StoryDeck({ slides }: StoryDeckProps) {
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = useRef(prefersReducedMotion());
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const elapsedRef = useRef<number>(0);

  const goTo = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(slides.length - 1, next));
      setIndex(clamped);
      setProgress(0);
      elapsedRef.current = 0;
    },
    [slides.length],
  );

  const next = useCallback(() => goTo(index + 1), [goTo, index]);
  const prev = useCallback(() => goTo(index - 1), [goTo, index]);

  useEffect(() => {
    if (reduced.current || paused) return;
    startRef.current = performance.now() - elapsedRef.current;

    const tick = (now: number) => {
      const elapsed = now - startRef.current;
      elapsedRef.current = elapsed;
      const pct = Math.min(100, (elapsed / AUTOPLAY_MS) * 100);
      setProgress(pct);
      if (pct >= 100) {
        if (index < slides.length - 1) {
          goTo(index + 1);
        }
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [index, paused, goTo, slides.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown" || e.key === "ArrowRight") next();
      if (e.key === "ArrowUp" || e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev]);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("button, a, textarea, input")) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (x < rect.width * 0.35) {
      prev();
    } else {
      next();
    }
  };

  return (
    <div
      className="relative h-screen w-full overflow-hidden select-none"
      onClick={handleClick}
      onPointerDown={() => setPaused(true)}
      onPointerUp={() => setPaused(false)}
      onPointerLeave={() => setPaused(false)}
    >
      <div className="absolute inset-x-0 top-0 z-20 flex gap-1.5 p-3">
        {slides.map((_, i) => (
          <div
            key={i}
            className="h-1 flex-1 overflow-hidden rounded-full bg-white/20"
          >
            <div
              className="h-full bg-white"
              style={{
                width:
                  i < index ? "100%" : i === index ? `${progress}%` : "0%",
                transition: i === index ? "none" : "width 200ms ease",
              }}
            />
          </div>
        ))}
      </div>

      <div
        className="flex h-full w-full flex-col"
        style={{
          transform: `translateY(-${index * 100}vh)`,
          transition: reduced.current
            ? "none"
            : "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        {slides.map((render, i) => (
          <div key={i} className="h-screen w-full shrink-0">
            {render(i === index)}
          </div>
        ))}
      </div>
    </div>
  );
}
