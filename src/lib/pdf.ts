import { deflateSync } from "node:zlib";
import QRCode from "qrcode";

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 56;

export type PosterPdfInput = {
  shopName: string;
  headline: string;
  subline: string;
  reward: string;
  total: number;
  unit: string;
  accent: string;
  joinUrl: string;
  brandName: string;
  /** The support address, or null when none is set. */
  supportEmail: string | null;
};

/** PDF strings are bytes. Keep the poster to Latin-1 and escape the syntax. */
function ascii(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]/g, "?");
}

function escapePdf(value: string): string {
  return ascii(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function rgb(value: number): string {
  return Number(value.toFixed(3)).toString();
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : "8ed462";
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function luminance(color: [number, number, number]): number {
  return 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2];
}

function fill(color: [number, number, number]): string {
  return `${rgb(color[0])} ${rgb(color[1])} ${rgb(color[2])} rg`;
}

function stroke(color: [number, number, number]): string {
  return `${rgb(color[0])} ${rgb(color[1])} ${rgb(color[2])} RG`;
}

function textWidth(value: string, size: number, bold: boolean): number {
  return ascii(value).length * size * (bold ? 0.55 : 0.51);
}

function fit(value: string, max: number, size: number, bold: boolean): string {
  const source = ascii(value);
  if (textWidth(source, size, bold) <= max) return source;
  let out = source;
  while (out.length > 3 && textWidth(`${out}...`, size, bold) > max) {
    out = out.slice(0, -1);
  }
  return `${out.trimEnd()}...`;
}

function text(
  value: string,
  x: number,
  y: number,
  size: number,
  bold = false,
  color: [number, number, number] = [0.17, 0.18, 0.16],
): string {
  return `BT /${bold ? "F2" : "F1"} ${size} Tf ${fill(color)} 1 0 0 1 ${rgb(x)} ${rgb(y)} Tm (${escapePdf(value)}) Tj ET`;
}

function centered(
  value: string,
  y: number,
  size: number,
  bold = false,
  color: [number, number, number] = [0.17, 0.18, 0.16],
): string {
  const width = textWidth(value, size, bold);
  return text(value, (PAGE_W - width) / 2, y, size, bold, color);
}

function circle(
  x: number,
  y: number,
  r: number,
  fillColor: [number, number, number],
  strokeColor: [number, number, number] = fillColor,
): string {
  const k = 0.5522847498;
  const path = [
    `${rgb(x + r)} ${rgb(y)} m`,
    `${rgb(x + r)} ${rgb(y + r * k)} ${rgb(x + r * k)} ${rgb(y + r)} ${rgb(x)} ${rgb(y + r)} c`,
    `${rgb(x - r * k)} ${rgb(y + r)} ${rgb(x - r)} ${rgb(y + r * k)} ${rgb(x - r)} ${rgb(y)} c`,
    `${rgb(x - r)} ${rgb(y - r * k)} ${rgb(x - r * k)} ${rgb(y - r)} ${rgb(x)} ${rgb(y - r)} c`,
    `${rgb(x + r * k)} ${rgb(y - r)} ${rgb(x + r)} ${rgb(y - r * k)} ${rgb(x + r)} ${rgb(y)} c`,
  ].join("\n");
  return `q\n${fill(fillColor)}\n${path}\nf\nQ\nq\n${stroke(strokeColor)}\n1 w\n${path}\nS\nQ`;
}

function quietCircle(x: number, y: number, r: number, color: [number, number, number]): string {
  const k = 0.5522847498;
  const path = [
    `${rgb(x + r)} ${rgb(y)} m`,
    `${rgb(x + r)} ${rgb(y + r * k)} ${rgb(x + r * k)} ${rgb(y + r)} ${rgb(x)} ${rgb(y + r)} c`,
    `${rgb(x - r * k)} ${rgb(y + r)} ${rgb(x - r)} ${rgb(y + r * k)} ${rgb(x - r)} ${rgb(y)} c`,
    `${rgb(x - r)} ${rgb(y - r * k)} ${rgb(x - r * k)} ${rgb(y - r)} ${rgb(x)} ${rgb(y - r)} c`,
    `${rgb(x + r * k)} ${rgb(y - r)} ${rgb(x + r)} ${rgb(y - r * k)} ${rgb(x + r)} ${rgb(y)} c`,
  ].join("\n");
  return `q\n${fill(color)}\n${path}\nf\nQ`;
}

/**
 * The QR image is a 1-bit DeviceGray bitmap. In this colour space 1 is white
 * and 0 is black. The QR library marks dark modules with 1, so the bits are
 * inverted here. Deflate keeps the image small and needs no PNG parser.
 */
function qrBitmap(value: string): { width: number; height: number; data: Buffer } {
  const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
  const size = qr.modules.size;
  const rowBytes = Math.ceil(size / 8);
  const raw = Buffer.alloc(rowBytes * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (qr.modules.data[y * size + x]) continue;
      raw[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return { width: size, height: size, data: deflateSync(raw) };
}

/** A4, one page, Helvetica. No native library and no image service. */
export function buildPosterPdf(input: PosterPdfInput): Buffer {
  const accent = hexToRgb(input.accent);
  const onAccent: [number, number, number] =
    luminance(accent) > 0.55 ? [0.17, 0.18, 0.16] : [1, 1, 1];
  const quiet: [number, number, number] = [0.55, 0.56, 0.52];
  const qr = qrBitmap(input.joinUrl);

  const reward = fit(input.reward, 270, 15, true);
  const dots = Math.min(8, Math.max(1, input.total));
  const dotGap = 19;
  const dotStart = PAGE_W - MARGIN - 16 - (dots - 1) * dotGap;

  const ops: string[] = [];
  ops.push(`q\n1 1 1 rg\n0 0 ${PAGE_W} ${PAGE_H} re\nf\nQ`);
  ops.push(quietCircle(MARGIN + 5, 789, 5, accent));
  ops.push(text(`${input.shopName.toUpperCase()} - ${input.brandName.toUpperCase()}`, MARGIN + 17, 786, 8.5, true, quiet));
  ops.push(`q\n0.86 0.85 0.81 RG\n0.8 w\n${MARGIN} 770 m\n${PAGE_W - MARGIN} 770 l\nS\nQ`);

  ops.push(text(input.headline, MARGIN, 716, 36, true));
  ops.push(text(input.subline, MARGIN, 692, 12, false, quiet));

  ops.push(`q\n${fill(accent)}\n${MARGIN} 588 483.28 84 re\nf\nQ`);
  ops.push(text("REWARD", MARGIN + 20, 648, 8.5, true, onAccent));
  ops.push(text(reward, MARGIN + 20, 620, 15, true, onAccent));
  ops.push(text(`${input.total} ${input.unit}`, MARGIN + 20, 600, 9.5, false, onAccent));
  for (let index = 0; index < dots; index += 1) {
    ops.push(circle(dotStart + index * dotGap, 620, 6.2, [1, 1, 1], onAccent));
  }

  ops.push(`q\n1 1 1 rg\n147.64 270 300 300 re\nf\nQ`);
  ops.push(`q\n0.9 0.89 0.85 RG\n0.8 w\n148.04 270.4 299.2 299.2 re\nS\nQ`);
  ops.push(`q\n250 0 0 250 172.64 295 cm\n/Im0 Do\nQ`);

  ops.push(centered("Point your phone camera here", 238, 15, true));
  ops.push(centered("No app. Scan, type your name, done.", 220, 10.5, false, quiet));
  const join = fit(input.joinUrl, 450, 8, false);
  ops.push(centered(join, 198, 8, false, quiet));

  ops.push(`q\n0.86 0.85 0.81 RG\n0.8 w\n${MARGIN} 120 m\n${PAGE_W - MARGIN} 120 l\nS\nQ`);
  const footer = input.supportEmail ? `${input.brandName} - ${input.supportEmail}` : input.brandName;
  ops.push(text(footer, MARGIN, 92, 9, true, quiet));
  ops.push(text("One scan to join", PAGE_W - MARGIN - textWidth("One scan to join", 9, false), 92, 9, false, quiet));

  const content = Buffer.from(ops.join("\n"), "latin1");
  const chunks: Buffer[] = [];
  const offsets: number[] = [];
  let offset = 0;
  const push = (chunk: Buffer | string) => {
    const buffer = typeof chunk === "string" ? Buffer.from(chunk, "latin1") : chunk;
    chunks.push(buffer);
    offset += buffer.length;
  };
  const start = (number: number) => {
    offsets[number] = offset;
    push(`${number} 0 obj\n`);
  };
  const end = () => push("endobj\n");

  push("%PDF-1.4\n");
  push("%\xE2\xE3\xCF\xD3\n");

  start(1);
  push("<< /Type /Catalog /Pages 2 0 R >>\n");
  end();

  start(2);
  push("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\n");
  end();

  start(3);
  push(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
      `/Resources << /Font << /F1 5 0 R /F2 6 0 R >> /XObject << /Im0 7 0 R >> >> ` +
      "/Contents 4 0 R >>\n",
  );
  end();

  start(4);
  push(`<< /Length ${content.length} >>\nstream\n`);
  push(content);
  push("\nendstream\n");
  end();

  start(5);
  push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\n");
  end();

  start(6);
  push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\n");
  end();

  start(7);
  push(
    `<< /Type /XObject /Subtype /Image /Width ${qr.width} /Height ${qr.height} ` +
      `/ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /FlateDecode /Length ${qr.data.length} >>\nstream\n`,
  );
  push(qr.data);
  push("\nendstream\n");
  end();

  start(8);
  push(
    `<< /Title (${escapePdf(`${input.shopName} poster`)}) ` +
      `/Creator (${escapePdf(input.brandName)}) /Producer (${escapePdf(input.brandName)}) >>\n`,
  );
  end();

  const xref = offset;
  push("xref\n0 9\n");
  push("0000000000 65535 f \n");
  for (let index = 1; index <= 8; index += 1) {
    push(`${String(offsets[index]).padStart(10, "0")} 00000 n \n`);
  }
  push(`trailer\n<< /Size 9 /Root 1 0 R /Info 8 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  return Buffer.concat(chunks);
}
