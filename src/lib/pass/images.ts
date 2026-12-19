import { faceForState } from "@/lib/cards/engine";
import { parseHex, withAlpha, type Rgba } from "@/lib/colors";
import {
  createCanvas,
  encodePng,
  paintCircle,
  paintCover,
  paintOver,
  paintRoundRect,
  scaleCanvas,
  type Canvas,
} from "@/lib/png";
import type { CardState } from "./types";

function icon(size: number, accent: Rgba, ink: Rgba): Canvas {
  const c = createCanvas(size, size);
  const r = Math.round(size * 0.23);
  paintRoundRect(c, 0, 0, size, size, r, accent);
  paintCircle(c, size / 2, size / 2, size * 0.26, withAlpha(ink, 0.92), Math.max(1, size * 0.09));
  paintCircle(c, size / 2, size / 2, size * 0.08, ink);
  return c;
}

function drawnLogo(size: number, accent: Rgba, ink: Rgba): Canvas {
  const c = createCanvas(size, size);
  paintCircle(c, size / 2, size / 2, size * 0.46, accent);
  paintCircle(c, size / 2, size / 2, size * 0.28, withAlpha(ink, 0.9), Math.max(1, size * 0.1));
  return c;
}

/**
 * The strip sits under the card header. It draws the stamps: filled dots for
 * earned visits, rings for the ones still to come.
 */
function strip(width: number, height: number, card: CardState, photo?: Canvas): Canvas {
  const face = faceForState(card);
  const bg = parseHex(card.colors.background);
  const fg = parseHex(card.colors.foreground);
  const accent = parseHex(card.colors.accent);
  const c = createCanvas(width, height, bg);

  // The shop photo sits behind the stamps. A wash of the card colour keeps the
  // dots and the bar easy to read on a busy picture.
  if (photo) {
    paintCover(c, photo);
    paintRoundRect(c, 0, 0, width, height, 0, withAlpha(bg, 0.55));
  }

  const scale = width / 375;

  // A coupon is one use, and a prepaid card is a balance: a ticket band, not dots.
  if (face.coupon || face.kind === "prepaid") {
    const pad = 22 * scale;
    paintRoundRect(c, pad, height * 0.28, width - pad * 2, height * 0.44, height * 0.1, withAlpha(accent, 0.9));
    return c;
  }

  // Points, levels, memberships and packs do not fit as dots. Draw a bar.
  if (face.kind === "points" || face.kind === "levels" || face.kind === "membership" || face.kind === "pack") {
    const pad = 22 * scale;
    const barHeight = height * 0.2;
    const top = (height - barHeight) / 2;
    const barWidth = width - pad * 2;
    paintRoundRect(c, pad, top, barWidth, barHeight, barHeight / 2, withAlpha(fg, 0.16));
    const ratio = Math.min(1, face.earned / Math.max(1, face.total));
    if (ratio > 0) {
      paintRoundRect(c, pad, top, barWidth * ratio, barHeight, barHeight / 2, accent);
    }
    return c;
  }

  const total = face.total;
  const earned = face.earned;
  const pad = 22 * scale;

  const perRow = total <= 5 ? total : Math.ceil(total / 2);
  const rows = Math.ceil(total / perRow);
  const gap = 10 * scale;

  const rowHeight = (height - pad * 2) / rows;
  const usableWidth = width - pad * 2;
  const radius = Math.min(
    rowHeight * 0.36,
    (usableWidth - gap * (perRow - 1)) / (perRow * 2 + 0.2),
    15 * scale,
  );

  for (let i = 0; i < total; i++) {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    const count = Math.min(perRow, total - row * perRow);
    const rowWidth = count * radius * 2 + (count - 1) * gap;
    const startX = (width - rowWidth) / 2 + radius;
    const cy = pad + rowHeight * row + rowHeight / 2;
    const cx = startX + col * (radius * 2 + gap);
    if (i < earned) {
      paintCircle(c, cx, cy, radius, accent);
    } else {
      paintCircle(c, cx, cy, radius, withAlpha(fg, 0.28), Math.max(1.5 * scale, 1.5));
    }
  }

  return c;
}

/**
 * Google Wallet crops the program logo to a circle, and needs at least
 * 660x660 px. Draw it on a full square with a full-bleed background, so the
 * corners have no transparent pixels, and keep the mark inside the safe area
 * (Google asks for a 15% margin).
 */
export function buildGoogleLogo(card: CardState, size = 1024, picture?: Canvas): Buffer {
  const accent = parseHex(card.colors.accent);
  const ink = parseHex(card.colors.background);
  if (picture) {
    // The shop logo is transparent, so put it on the card colour first.
    const c = createCanvas(size, size, ink);
    paintOver(c, scaleCanvas(picture, size, size));
    return encodePng(c);
  }
  const c = createCanvas(size, size, accent);
  paintCircle(c, size / 2, size / 2, size * 0.26, withAlpha(ink, 0.92), size * 0.09);
  paintCircle(c, size / 2, size / 2, size * 0.08, ink);
  return encodePng(c);
}

/**
 * Every file Apple expects. Sizes follow the @1x, @2x, @3x pattern.
 */
export type PassPictures = { logo?: Canvas; photo?: Canvas };

export function buildImages(card: CardState, pictures: PassPictures = {}): Record<string, Buffer> {
  const accent = parseHex(card.colors.accent);
  const ink = parseHex(card.colors.background);
  const files: Record<string, Buffer> = {};

  const icons: Array<[string, number]> = [
    ["icon.png", 29],
    ["icon@2x.png", 58],
    ["icon@3x.png", 87],
  ];
  for (const [name, size] of icons) files[name] = encodePng(icon(size, accent, ink));

  const logos: Array<[string, number]> = [
    ["logo.png", 50],
    ["logo@2x.png", 100],
    ["logo@3x.png", 150],
  ];
  for (const [name, size] of logos) {
    files[name] = encodePng(pictures.logo ? scaleCanvas(pictures.logo, size, size) : drawnLogo(size, accent, ink));
  }

  const strips: Array<[string, number, number]> = [
    ["strip.png", 375, 123],
    ["strip@2x.png", 750, 246],
    ["strip@3x.png", 1125, 369],
  ];
  for (const [name, w, h] of strips) files[name] = encodePng(strip(w, h, card, pictures.photo));

  return files;
}
