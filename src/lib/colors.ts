export type Rgba = readonly [number, number, number, number];

/** "#111111" or "#abc" to [r,g,b,255]. Falls back to black. */
export function parseHex(hex: string): Rgba {
  const clean = hex.trim().replace("#", "");
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r, g, b, 255];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if ([r, g, b].every((n) => Number.isFinite(n))) return [r, g, b, 255];
  }
  return [0, 0, 0, 255];
}

/** Wallet wants "rgb(r, g, b)", not hex. */
export function toRgb(hex: string): string {
  const [r, g, b] = parseHex(hex);
  return `rgb(${r}, ${g}, ${b})`;
}

export function withAlpha(color: Rgba, alpha: number): Rgba {
  return [color[0], color[1], color[2], Math.max(0, Math.min(255, Math.round(alpha * 255)))];
}

export function toHex(color: Rgba): string {
  const part = (n: number) => n.toString(16).padStart(2, "0");
  return `#${part(color[0])}${part(color[1])}${part(color[2])}`;
}
