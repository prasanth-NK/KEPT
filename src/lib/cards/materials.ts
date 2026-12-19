import type { CardKind } from "./kind";
import type { CardColors } from "../pass/types";

export type CardMaterial = {
  surface: string;
  foreground: string;
  accent: string;
  accentText: string;
  muted: string;
  track: string;
  rim: string;
  badgeBg: string;
  finish: string;
  isLight: boolean;
  pattern: "dots" | "wheel" | "lines" | "tiers" | "chip" | "ring" | "grid" | "ticket";
  colors: CardColors;
};

export const CARD_MATERIALS: Record<CardKind, CardMaterial> = {
  stamps: {
    surface:
      "radial-gradient(120% 90% at 15% 0%, #2C2920 0%, #171612 58%, #100F0C 100%)",
    foreground: "#F6F2E7",
    accent: "#9BE460",
    accentText: "#14160F",
    muted: "#B5AFA2",
    track: "rgba(246, 242, 231, 0.16)",
    rim: "rgba(255, 255, 255, 0.16)",
    badgeBg: "rgba(155, 228, 96, 0.14)",
    finish: "Brushed Espresso · Lime Foil",
    isLight: false,
    pattern: "dots",
    colors: { background: "#1B1A16", foreground: "#F6F2E7", accent: "#9BE460" },
  },
  spin: {
    surface:
      "radial-gradient(120% 95% at 85% 5%, #4A2316 0%, #26120B 56%, #180B06 100%)",
    foreground: "#FFF4E8",
    accent: "#FF9E55",
    accentText: "#1C0D07",
    muted: "#D4B39D",
    track: "rgba(255, 244, 232, 0.16)",
    rim: "rgba(255, 198, 150, 0.22)",
    badgeBg: "rgba(255, 158, 85, 0.16)",
    finish: "Spiced Copper · Satin Noir",
    isLight: false,
    pattern: "wheel",
    colors: { background: "#2B160F", foreground: "#FFF4E8", accent: "#FF9E55" },
  },
  points: {
    surface:
      "linear-gradient(155deg, #FCF9F2 0%, #F3EDE0 55%, #EBE2CE 100%)",
    foreground: "#16241C",
    accent: "#266D49",
    accentText: "#FFFFFF",
    muted: "#5B6B60",
    track: "rgba(22, 36, 28, 0.14)",
    rim: "rgba(22, 36, 28, 0.14)",
    badgeBg: "rgba(38, 109, 73, 0.10)",
    finish: "Limestone Paper · Sage Foil",
    isLight: true,
    pattern: "lines",
    colors: { background: "#F5EFE1", foreground: "#16241C", accent: "#266D49" },
  },
  levels: {
    surface:
      "linear-gradient(145deg, #252C2F 0%, #161B1D 55%, #0F1314 100%)",
    foreground: "#F3F5F2",
    accent: "#ECD06F",
    accentText: "#14160F",
    muted: "#ABB6B9",
    track: "rgba(243, 245, 242, 0.15)",
    rim: "rgba(236, 208, 111, 0.25)",
    badgeBg: "rgba(236, 208, 111, 0.14)",
    finish: "Graphite Steel · Champagne Gold",
    isLight: false,
    pattern: "tiers",
    colors: { background: "#171D1F", foreground: "#F3F5F2", accent: "#ECD06F" },
  },
  prepaid: {
    surface:
      "radial-gradient(110% 100% at 10% 0%, #1D4533 0%, #0E261C 62%, #081812 100%)",
    foreground: "#F2F8F4",
    accent: "#88E2A0",
    accentText: "#091B13",
    muted: "#A4C2B0",
    track: "rgba(242, 248, 244, 0.16)",
    rim: "rgba(136, 226, 160, 0.24)",
    badgeBg: "rgba(136, 226, 160, 0.14)",
    finish: "Racing Emerald · Mint Emboss",
    isLight: false,
    pattern: "chip",
    colors: { background: "#10281E", foreground: "#F2F8F4", accent: "#88E2A0" },
  },
  membership: {
    surface:
      "linear-gradient(160deg, #FFFFFF 0%, #F7F4EC 60%, #EFEAE0 100%)",
    foreground: "#191918",
    accent: "#6C45B8",
    accentText: "#FFFFFF",
    muted: "#64615B",
    track: "rgba(25, 25, 24, 0.12)",
    rim: "rgba(25, 25, 24, 0.14)",
    badgeBg: "rgba(108, 69, 184, 0.10)",
    finish: "Porcelain Matte · Plum Crest",
    isLight: true,
    pattern: "ring",
    colors: { background: "#F8F5EE", foreground: "#191918", accent: "#6C45B8" },
  },
  pack: {
    surface:
      "radial-gradient(125% 100% at 85% 0%, #243160 0%, #131B3A 58%, #0B1026 100%)",
    foreground: "#F3F5FD",
    accent: "#A8B8FF",
    accentText: "#0B1026",
    muted: "#A8B2D6",
    track: "rgba(243, 245, 253, 0.16)",
    rim: "rgba(168, 184, 255, 0.24)",
    badgeBg: "rgba(168, 184, 255, 0.14)",
    finish: "Midnight Sapphire · Chrome Ink",
    isLight: false,
    pattern: "grid",
    colors: { background: "#151D3E", foreground: "#F3F5FD", accent: "#A8B8FF" },
  },
  coupon: {
    surface:
      "linear-gradient(155deg, #FFF7E8 0%, #FBEBD0 55%, #F4DCB5 100%)",
    foreground: "#2A1711",
    accent: "#D9503A",
    accentText: "#FFFFFF",
    muted: "#705347",
    track: "rgba(42, 23, 17, 0.16)",
    rim: "rgba(42, 23, 17, 0.15)",
    badgeBg: "rgba(217, 80, 58, 0.12)",
    finish: "Apricot Linen · Vermilion Seal",
    isLight: true,
    pattern: "ticket",
    colors: { background: "#FBEBD0", foreground: "#2A1711", accent: "#D9503A" },
  },
};

export const MATERIAL_PRESETS: Array<{ name: string; finish: string; colors: CardColors }> = [
  { name: "Espresso", finish: CARD_MATERIALS.stamps.finish, colors: CARD_MATERIALS.stamps.colors },
  { name: "Limestone", finish: CARD_MATERIALS.points.finish, colors: CARD_MATERIALS.points.colors },
  { name: "Copper", finish: CARD_MATERIALS.spin.finish, colors: CARD_MATERIALS.spin.colors },
  { name: "Graphite", finish: CARD_MATERIALS.levels.finish, colors: CARD_MATERIALS.levels.colors },
  { name: "Emerald", finish: CARD_MATERIALS.prepaid.finish, colors: CARD_MATERIALS.prepaid.colors },
  { name: "Porcelain", finish: CARD_MATERIALS.membership.finish, colors: CARD_MATERIALS.membership.colors },
  { name: "Sapphire", finish: CARD_MATERIALS.pack.finish, colors: CARD_MATERIALS.pack.colors },
  { name: "Apricot", finish: CARD_MATERIALS.coupon.finish, colors: CARD_MATERIALS.coupon.colors },
];

function hexLuminance(hex: string): number {
  const clean = hex.replace("#", "").trim();
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const parsed = Number.parseInt(full, 16);
  if (Number.isNaN(parsed)) return 0.1;
  const r = ((parsed >> 16) & 255) / 255;
  const g = ((parsed >> 8) & 255) / 255;
  const b = (parsed & 255) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * Derive an elevated physical material finish from any custom shop colors.
 * Matches a curated preset when colors match closely; otherwise generates
 * layered sheen, border rim, and contrast-safe tokens automatically.
 */
export function materialForShopColors(colors: CardColors, kind: CardKind = "stamps"): CardMaterial {
  const presetMatch = (Object.values(CARD_MATERIALS) as CardMaterial[]).find(
    (m) =>
      m.colors.background.toLowerCase() === colors.background.toLowerCase() &&
      m.colors.accent.toLowerCase() === colors.accent.toLowerCase(),
  );
  if (presetMatch) return presetMatch;

  const bgLum = hexLuminance(colors.background);
  const isLight = bgLum > 0.45;
  const accentIsLight = hexLuminance(colors.accent) > 0.45;

  return {
    surface: isLight
      ? `linear-gradient(155deg, ${colors.background} 0%, color-mix(in srgb, ${colors.background} 90%, #14160F) 100%)`
      : `radial-gradient(120% 95% at 20% 0%, color-mix(in srgb, ${colors.background} 82%, #FFFFFF) 0%, ${colors.background} 60%, color-mix(in srgb, ${colors.background} 76%, #000000) 100%)`,
    foreground: colors.foreground,
    accent: colors.accent,
    accentText: accentIsLight ? "#14160F" : "#FFFFFF",
    muted: `color-mix(in srgb, ${colors.foreground} 68%, ${colors.background})`,
    track: `color-mix(in srgb, ${colors.foreground} 16%, transparent)`,
    rim: isLight ? `color-mix(in srgb, ${colors.foreground} 14%, transparent)` : "rgba(255, 255, 255, 0.16)",
    badgeBg: `color-mix(in srgb, ${colors.accent} 14%, transparent)`,
    finish: CARD_MATERIALS[kind].finish,
    isLight,
    pattern: CARD_MATERIALS[kind].pattern,
    colors,
  };
}
