/**
 * A small PNG writer. No native modules, no image service, no network.
 *
 * We use it to draw the card art that goes inside the .pkpass bundle. It is
 * pure JavaScript on top of node:zlib, so it cannot break on a machine that
 * has different binaries.
 */
import { deflateSync, inflateSync } from "node:zlib";
import type { Rgba } from "./colors";

export type Canvas = { width: number; height: number; data: Uint8Array };

export function createCanvas(width: number, height: number, fill?: Rgba): Canvas {
  const data = new Uint8Array(width * height * 4);
  if (fill) {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = fill[0];
      data[i + 1] = fill[1];
      data[i + 2] = fill[2];
      data[i + 3] = fill[3];
    }
  }
  return { width, height, data };
}

/** Source-over blend of one pixel. */
function blend(c: Canvas, x: number, y: number, color: Rgba, coverage: number) {
  const a = (color[3] / 255) * coverage;
  if (a <= 0.0001) return;
  if (x < 0 || y < 0 || x >= c.width || y >= c.height) return;
  const i = (y * c.width + x) * 4;
  const d = c.data;
  const da = d[i + 3] / 255;
  const outA = a + da * (1 - a);
  if (outA <= 0) {
    d[i + 3] = 0;
    return;
  }
  d[i] = Math.round((color[0] * a + d[i] * da * (1 - a)) / outA);
  d[i + 1] = Math.round((color[1] * a + d[i + 1] * da * (1 - a)) / outA);
  d[i + 2] = Math.round((color[2] * a + d[i + 2] * da * (1 - a)) / outA);
  d[i + 3] = Math.round(outA * 255);
}

function clamp01(n: number) {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

/** Distance from a point to a rounded rectangle. Negative means inside. */
function roundRectDistance(
  px: number,
  py: number,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  radius: number,
) {
  const qx = Math.abs(px - cx) - (halfW - radius);
  const qy = Math.abs(py - cy) - (halfH - radius);
  const ax = Math.max(qx, 0);
  const ay = Math.max(qy, 0);
  return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - radius;
}

export function paintRoundRect(
  c: Canvas,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  color: Rgba,
) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const halfW = w / 2;
  const halfH = h / 2;
  const r = Math.min(radius, halfW, halfH);
  const x0 = Math.max(0, Math.floor(x - 1));
  const x1 = Math.min(c.width - 1, Math.ceil(x + w + 1));
  const y0 = Math.max(0, Math.floor(y - 1));
  const y1 = Math.min(c.height - 1, Math.ceil(y + h + 1));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const d = roundRectDistance(px + 0.5, py + 0.5, cx, cy, halfW, halfH, r);
      const coverage = clamp01(0.5 - d);
      if (coverage > 0) blend(c, px, py, color, coverage);
    }
  }
}

export function paintCircle(
  c: Canvas,
  cx: number,
  cy: number,
  radius: number,
  color: Rgba,
  lineWidth?: number,
) {
  const outer = radius + (lineWidth ?? 0) / 2;
  const inner = radius - (lineWidth ?? 0) / 2;
  const x0 = Math.max(0, Math.floor(cx - outer - 1));
  const x1 = Math.min(c.width - 1, Math.ceil(cx + outer + 1));
  const y0 = Math.max(0, Math.floor(cy - outer - 1));
  const y1 = Math.min(c.height - 1, Math.ceil(cy + outer + 1));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const d = Math.hypot(px + 0.5 - cx, py + 0.5 - cy);
      let coverage: number;
      if (lineWidth && lineWidth > 0) {
        coverage = clamp01(Math.min(outer - d, d - inner) + 0.5);
      } else {
        coverage = clamp01(radius - d + 0.5);
      }
      if (coverage > 0) blend(c, px, py, color, coverage);
    }
  }
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([length, typeBuf, data, crc]);
}

/**
 * Read a PNG the browser made on a canvas. It accepts the one safe case:
 * 8-bit RGB or RGBA, not interlaced. Those are the files the designer sends,
 * and a strict reader means an upload cannot smuggle in something else.
 */
export function decodePng(buffer: Buffer): Canvas {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (buffer.length < 8 || signature.some((byte, i) => buffer[i] !== byte)) {
    throw new Error("Not a PNG file.");
  }

  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const parts: Buffer[] = [];
  let pos = 8;

  while (pos + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(pos);
    const type = buffer.toString("ascii", pos + 4, pos + 8);
    const data = buffer.subarray(pos + 8, pos + 8 + length);
    pos += 12 + length;
    if (type === "IHDR") {
      if (data.length < 13) throw new Error("The PNG header is short.");
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === "IDAT") {
      parts.push(data);
    } else if (type === "IEND") {
      break;
    }
  }

  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2) || interlace !== 0) {
    throw new Error("Use an 8-bit PNG with no interlacing.");
  }
  if (width < 1 || height < 1 || width * height > 4_000_000) {
    throw new Error("That PNG is too large.");
  }
  if (parts.length === 0) throw new Error("The PNG has no image data.");

  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  const expected = (stride + 1) * height;

  let raw: Buffer;
  try {
    // A small PNG can inflate to a huge buffer. Stop at the exact size the
    // header promises, so a zip bomb cannot exhaust memory.
    raw = inflateSync(Buffer.concat(parts), { maxOutputLength: expected });
  } catch {
    throw new Error("The PNG data is damaged.");
  }

  if (raw.length < expected) throw new Error("The PNG data is short.");

  const out = new Uint8Array(width * height * 4);
  let prev = new Uint8Array(stride);

  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    const current = new Uint8Array(stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? current[i - channels] : 0;
      const b = prev[i];
      const c = i >= channels ? prev[i - channels] : 0;
      const value = line[i];
      let result: number;
      switch (filter) {
        case 0:
          result = value;
          break;
        case 1:
          result = value + a;
          break;
        case 2:
          result = value + b;
          break;
        case 3:
          result = value + ((a + b) >> 1);
          break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          result = value + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
          break;
        }
        default:
          throw new Error("The PNG uses an unknown filter.");
      }
      current[i] = result & 0xff;
    }
    for (let x = 0; x < width; x++) {
      const si = x * channels;
      const di = (y * width + x) * 4;
      out[di] = current[si];
      out[di + 1] = current[si + 1];
      out[di + 2] = current[si + 2];
      out[di + 3] = channels === 4 ? current[si + 3] : 255;
    }
    prev = current;
  }

  return { width, height, data: out };
}

function sample(src: Canvas, x: number, y: number): Rgba {
  const x0 = Math.max(0, Math.min(src.width - 1, Math.floor(x)));
  const y0 = Math.max(0, Math.min(src.height - 1, Math.floor(y)));
  const x1 = Math.min(src.width - 1, x0 + 1);
  const y1 = Math.min(src.height - 1, y0 + 1);
  const fx = Math.max(0, Math.min(1, x - x0));
  const fy = Math.max(0, Math.min(1, y - y0));
  const at = (px: number, py: number) => (py * src.width + px) * 4;
  const p00 = at(x0, y0);
  const p10 = at(x1, y0);
  const p01 = at(x0, y1);
  const p11 = at(x1, y1);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const channel = (offset: number) => {
    const top = mix(src.data[p00 + offset], src.data[p10 + offset], fx);
    const bottom = mix(src.data[p01 + offset], src.data[p11 + offset], fx);
    return Math.round(mix(top, bottom, fy));
  };
  return [channel(0), channel(1), channel(2), channel(3)];
}

/** Scale an image. Used for the pass logo, at each resolution. */
export function scaleCanvas(src: Canvas, width: number, height: number): Canvas {
  const out = createCanvas(width, height);
  for (let y = 0; y < height; y++) {
    const sy = ((y + 0.5) / height) * src.height - 0.5;
    for (let x = 0; x < width; x++) {
      const sx = ((x + 0.5) / width) * src.width - 0.5;
      const color = sample(src, sx, sy);
      const i = (y * width + x) * 4;
      out.data[i] = color[0];
      out.data[i + 1] = color[1];
      out.data[i + 2] = color[2];
      out.data[i + 3] = color[3];
    }
  }
  return out;
}

/** Draw src over c, cropped to fill it. The shop photo sits behind the stamps. */
export function paintCover(c: Canvas, src: Canvas, opacity = 1) {
  if (opacity <= 0 || src.width < 1 || src.height < 1) return;
  const scale = Math.max(c.width / src.width, c.height / src.height);
  const visibleW = c.width / scale;
  const visibleH = c.height / scale;
  const startX = (src.width - visibleW) / 2;
  const startY = (src.height - visibleH) / 2;
  for (let y = 0; y < c.height; y++) {
    const sy = startY + ((y + 0.5) / c.height) * visibleH - 0.5;
    for (let x = 0; x < c.width; x++) {
      const sx = startX + ((x + 0.5) / c.width) * visibleW - 0.5;
      blend(c, x, y, sample(src, sx, sy), opacity);
    }
  }
}

/** Put a same-size image over c, keeping its transparency. */
export function paintOver(c: Canvas, src: Canvas) {
  const scaled = src.width === c.width && src.height === c.height ? src : scaleCanvas(src, c.width, c.height);
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const i = (y * c.width + x) * 4;
      blend(c, x, y, [scaled.data[i], scaled.data[i + 1], scaled.data[i + 2], scaled.data[i + 3]], 1);
    }
  }
}

export function encodePng(c: Canvas): Buffer {
  const stride = c.width * 4;
  const raw = Buffer.alloc((stride + 1) * c.height);
  for (let y = 0; y < c.height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    Buffer.from(c.data.buffer, c.data.byteOffset + y * stride, stride).copy(
      raw,
      y * (stride + 1) + 1,
    );
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(c.width, 0);
  ihdr.writeUInt32BE(c.height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
