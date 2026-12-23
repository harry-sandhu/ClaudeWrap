import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import gsap from "gsap";

// Fixed per-slide timing is wrong here: a card that's just a big number
// needs far less time than one with four paragraphs of roast lines. Each
// slide's actual rendered text length (measured from the real DOM, not
// estimated ahead of time) sets its own autoplay duration instead.
const MIN_AUTOPLAY_MS = 4500;
const MAX_AUTOPLAY_MS = 12000;
const BASE_AUTOPLAY_MS = 3800;
const MS_PER_CHAR = 32;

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
  const frameRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const durationsRef = useRef<number[]>([]);

  useLayoutEffect(() => {
    durationsRef.current = slideRefs.current.map((el) => {
      const chars = el?.textContent?.length ?? 0;
      return Math.max(MIN_AUTOPLAY_MS, Math.min(MAX_AUTOPLAY_MS, BASE_AUTOPLAY_MS + chars * MS_PER_CHAR));
    });
  }, [slides]);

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

    const duration = durationsRef.current[index] ?? MIN_AUTOPLAY_MS;
    const tick = (now: number) => {
      const elapsed = now - startRef.current;
      elapsedRef.current = elapsed;
      const pct = Math.min(100, (elapsed / duration) * 100);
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
    if (reduced.current || !frameRef.current) return;
    gsap.fromTo(
      frameRef.current,
      { scale: 0.985 },
      { scale: 1, duration: 0.45, ease: "power3.out" },
    );
  }, [index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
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
    <div className="flex h-screen w-full items-center justify-center overflow-hidden bg-ink select-none">
      <div
        ref={frameRef}
        className="relative h-full w-full overflow-hidden sm:rounded-[28px] sm:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)]"
        style={{
          aspectRatio: "9 / 16",
          height: "min(100vh, 900px)",
          width: "auto",
          maxWidth: "min(96vw, 480px)",
        }}
        onClick={handleClick}
        onPointerDown={() => setPaused(true)}
        onPointerUp={() => setPaused(false)}
        onPointerLeave={() => setPaused(false)}
      >
        <div className="absolute inset-x-0 top-0 z-20 flex gap-1.5 p-3">
          {slides.map((_, i) => (
            <div
              key={i}
              className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/35"
              style={{ mixBlendMode: "difference" }}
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
          className="flex h-full w-full flex-row"
          style={{
            transform: `translateX(-${index * 100}%)`,
            transition: reduced.current
              ? "none"
              : "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          {slides.map((render, i) => (
            <div
              key={i}
              ref={(el) => {
                slideRefs.current[i] = el;
              }}
              className="h-full w-full shrink-0"
            >
              {render(i === index)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
