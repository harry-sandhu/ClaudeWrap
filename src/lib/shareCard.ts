import type { Wrapped } from "../schema/wrapped";

const WIDTH = 1080;
const HEIGHT = 1920;

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function renderShareCard(data: Wrapped): Blob | null {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const isRoast = data.roastProfile?.available !== false;
  // Roast mode shares the same crimson/flame identity as the in-app share
  // slide, not a generic dark placeholder -- this PNG is the thing people
  // actually post, so it has to look like the loudest card in the deck,
  // not the calmest.
  const accent = isRoast ? "#bfff3c" : "#38bdf8";

  const gradient = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  if (isRoast) {
    gradient.addColorStop(0, "#e8184b");
    gradient.addColorStop(1, "#b8220c");
  } else {
    gradient.addColorStop(0, "#0a1420");
    gradient.addColorStop(1, "#0b0b0f");
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // A single giant faint glyph behind everything, the same device the live
  // deck uses on every card (GlyphField/ghost) -- it gives the exported PNG
  // a focal point and fills what would otherwise be dead vertical space,
  // instead of depending on text alone to fill the frame.
  ctx.save();
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = "#f5f5f7";
  ctx.font = "900 900px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(isRoast ? "✓" : "#", WIDTH / 2, HEIGHT / 2 + 260);
  ctx.restore();
  ctx.textAlign = "left";

  const highlight = data.shareableHighlights[0] ?? {
    type: "stat" as const,
    headline: "My year with AI.",
    subtext: undefined,
  };

  const paddingX = 100;
  const maxWidth = WIDTH - paddingX * 2;
  const footerY = HEIGHT - 150;
  let y = 260;

  ctx.fillStyle = accent;
  ctx.font = "700 36px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    isRoast ? `${data.meta.year} ROASTED` : `${data.meta.year} WRAPPED`,
    paddingX,
    y,
  );
  y += 140;

  ctx.fillStyle = "#f5f5f7";
  ctx.font = "900 84px system-ui, -apple-system, sans-serif";
  for (const line of wrapLines(ctx, highlight.headline, maxWidth)) {
    ctx.fillText(line, paddingX, y);
    y += 96;
  }

  if (highlight.subtext) {
    y += 24;
    ctx.fillStyle = "rgba(245,245,247,0.75)";
    ctx.font = "500 40px system-ui, -apple-system, sans-serif";
    for (const line of wrapLines(ctx, highlight.subtext, maxWidth)) {
      ctx.fillText(line, paddingX, y);
      y += 52;
    }
  }

  const archetypeLabel = data.insights?.personalityArchetype?.label.split("(")[0].trim();
  if (isRoast && archetypeLabel) {
    y += 56;
    ctx.fillStyle = "rgba(245,245,247,0.85)";
    ctx.font = "700 36px system-ui, -apple-system, sans-serif";
    ctx.fillText(archetypeLabel, paddingX, y);
  }

  const dareNumber = data.roastProfile?.slop?.totalLinesAdded;
  if (isRoast && dareNumber) {
    y += 90;
    ctx.fillStyle = "#f5f5f7";
    ctx.font = "900 56px system-ui, -apple-system, sans-serif";
    for (const line of wrapLines(
      ctx,
      `Beat ${dareNumber.toLocaleString()} lines. Or stay quiet.`,
      maxWidth,
    )) {
      ctx.fillText(line, paddingX, y);
      y += 64;
    }
  }

  if (isRoast && data.roastProfile?.projects) {
    const { shipped, abandoned, ongoing } = data.roastProfile.projects;
    const total = Math.max(1, shipped + ongoing + abandoned);
    y += 90;
    ctx.fillStyle = "rgba(245,245,247,0.6)";
    ctx.font = "700 28px system-ui, -apple-system, sans-serif";
    ctx.fillText("THE VERDICT IS IN", paddingX, y);
    y += 50;

    // An actual proportional bar instead of three isolated numbers -- it
    // reads at a glance, the way the in-app ShareBar does.
    const barH = 36;
    const segments: [number, string][] = [
      [shipped, "#bfff3c"],
      [ongoing, "#f5f5f7"],
      [abandoned, "rgba(245,245,247,0.3)"],
    ];
    let bx = paddingX;
    for (const [n, color] of segments) {
      const w = (n / total) * maxWidth;
      if (w > 0) {
        ctx.fillStyle = color;
        ctx.fillRect(bx, y, w, barH);
        bx += w;
      }
    }
    y += barH + 48;

    const stats: [string, number][] = [
      ["SHIPPED", shipped],
      ["ONGOING", ongoing],
      ["ABANDONED", abandoned],
    ];
    const colWidth = maxWidth / 3;
    stats.forEach(([label, n], i) => {
      const x = paddingX + colWidth * i;
      ctx.fillStyle = "#f5f5f7";
      ctx.font = "900 64px system-ui, -apple-system, sans-serif";
      ctx.fillText(String(n), x, y);
      ctx.fillStyle = "rgba(245,245,247,0.6)";
      ctx.font = "600 24px system-ui, -apple-system, sans-serif";
      ctx.fillText(label, x, y + 40);
    });
    y += 90;
  }

  // Footer: a real wordmark plus an explicit next step, sized to still be
  // legible at a social-feed thumbnail -- the only thing standing between
  // a viewer and actually trying this themselves, so it can't be an
  // afterthought line of fine print.
  ctx.strokeStyle = "rgba(245,245,247,0.25)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(paddingX, footerY - 60);
  ctx.lineTo(WIDTH - paddingX, footerY - 60);
  ctx.stroke();

  ctx.fillStyle = "#f5f5f7";
  ctx.font = "900 44px system-ui, -apple-system, sans-serif";
  ctx.fillText("CLAUDEWRAP", paddingX, footerY);

  ctx.fillStyle = "rgba(245,245,247,0.65)";
  ctx.font = "600 30px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    isRoast ? "Paste your GitHub. Get roasted too." : "Paste your GitHub. See your year.",
    paddingX,
    footerY + 48,
  );

  const dataUrl = canvas.toDataURL("image/png");
  const byteString = atob(dataUrl.split(",")[1]);
  const buffer = new Uint8Array(byteString.length);
  for (let i = 0; i < byteString.length; i++) {
    buffer[i] = byteString.charCodeAt(i);
  }
  return new Blob([buffer], { type: "image/png" });
}

export function downloadShareCard(data: Wrapped) {
  const blob = renderShareCard(data);
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `claudewrap-${data.meta.year}.png`;
  a.click();
  URL.revokeObjectURL(url);
}
