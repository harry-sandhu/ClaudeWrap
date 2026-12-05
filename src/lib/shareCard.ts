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

  const isRoast = Boolean(data.roastProfile?.available);
  const accent = isRoast ? "#fbbf24" : "#38bdf8";

  const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  if (isRoast) {
    gradient.addColorStop(0, "#1c1006");
    gradient.addColorStop(1, "#0b0b0f");
  } else {
    gradient.addColorStop(0, "#0a1420");
    gradient.addColorStop(1, "#0b0b0f");
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const highlight = data.shareableHighlights[0] ?? {
    type: "stat" as const,
    headline: "My year with AI.",
    subtext: undefined,
  };

  const paddingX = 100;
  const maxWidth = WIDTH - paddingX * 2;

  ctx.textAlign = "left";
  ctx.fillStyle = accent;
  ctx.font = "700 36px system-ui, -apple-system, sans-serif";
  ctx.fillText(`${data.meta.year} WRAPPED`, paddingX, 260);

  ctx.fillStyle = "#f5f5f7";
  ctx.font = "900 84px system-ui, -apple-system, sans-serif";
  const headlineLines = wrapLines(ctx, highlight.headline, maxWidth);
  let y = 400;
  for (const line of headlineLines) {
    ctx.fillText(line, paddingX, y);
    y += 96;
  }

  if (highlight.subtext) {
    ctx.fillStyle = "rgba(245,245,247,0.6)";
    ctx.font = "500 40px system-ui, -apple-system, sans-serif";
    const subLines = wrapLines(ctx, highlight.subtext, maxWidth);
    y += 24;
    for (const line of subLines) {
      ctx.fillText(line, paddingX, y);
      y += 52;
    }
  }

  if (isRoast && data.roastProfile?.projects) {
    const { shipped, abandoned, ongoing } = data.roastProfile.projects;
    const stats: [string, number][] = [
      ["SHIPPED", shipped],
      ["ONGOING", ongoing],
      ["ABANDONED", abandoned],
    ];
    const statY = HEIGHT - 520;
    const colWidth = maxWidth / 3;
    stats.forEach(([label, n], i) => {
      const x = paddingX + colWidth * i;
      ctx.textAlign = "left";
      ctx.fillStyle = "#f5f5f7";
      ctx.font = "900 64px system-ui, -apple-system, sans-serif";
      ctx.fillText(String(n), x, statY);
      ctx.fillStyle = "rgba(245,245,247,0.4)";
      ctx.font = "600 24px system-ui, -apple-system, sans-serif";
      ctx.fillText(label, x, statY + 40);
    });
  }

  ctx.fillStyle = "rgba(245,245,247,0.35)";
  ctx.font = "600 32px system-ui, -apple-system, sans-serif";
  ctx.fillText("ClaudeWrap", paddingX, HEIGHT - 100);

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
