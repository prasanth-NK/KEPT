/**
 * Checks the card design page against a running dev server:
 *
 *   1. a new shop opens its card design page
 *   2. only a PNG of the right size is accepted
 *   3. a colour change rebuilds the pass in the new colours
 *   4. a photo changes the strip and leaves the logo alone
 *   5. a logo changes the pass mark and the Google logo
 *   6. removing the photo brings the plain strip back
 *   7. the design page shows the saved pictures
 *
 * It adds one test shop on each run. The demo shops are not changed.
 *
 * Usage: node scripts/check-design.mjs [baseUrl]
 *        npm run check:design
 */
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import JSZip from "jszip";

const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const stamp = Date.now().toString(36);
const password = "stamps1234";

let failures = 0;

function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return {};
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

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([length, typeBuf, data, crc]);
}

/** A test PNG, made the same way a browser canvas makes one. */
function png(width, height, pixel) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = pixel(x, y);
      const at = y * (stride + 1) + 1 + x * 4;
      raw[at] = r;
      raw[at + 1] = g;
      raw[at + 2] = b;
      raw[at + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function solid(width, height, rgba) {
  return png(width, height, () => rgba);
}

function dataUrl(buffer) {
  return `data:image/png;base64,${buffer.toString("base64")}`;
}

function hash(buffer) {
  return createHash("sha256").update(buffer).digest("hex").slice(0, 16);
}

function pngSize(buffer) {
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

async function signupShop() {
  const shopName = `Design Check ${stamp}`;
  const email = `check+design+${stamp}@signup.test`;
  const created = await fetch(`${base}/api/demo/signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      shopName,
      ownerName: "Design Check Owner",
      email,
      password,
      kind: "stamps",
      reward: "A free test coffee",
    }),
  });
  const body = await readJson(created);
  const login = await fetch(`${base}/api/staff/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const cookie = (login.headers.getSetCookie?.()[0] ?? login.headers.get("set-cookie") ?? "").split(";")[0];
  check(
    "a new shop opens with an owner",
    created.status === 201 && Boolean(body.slug) && cookie.startsWith("kept_session="),
    created.status === 201 ? body.slug : JSON.stringify(body),
  );
  return { slug: body.slug, cookie };
}

async function saveDesign(cookie, body) {
  const response = await fetch(`${base}/api/counter/design`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await readJson(response) };
}

async function passFiles(serial, token) {
  const query = token ? `?token=${encodeURIComponent(token)}` : "";
  const response = await fetch(`${base}/api/passes/${encodeURIComponent(serial)}${query}`);
  if (!response.ok) throw new Error(`The pass did not build: ${response.status}`);
  const zip = await JSZip.loadAsync(await response.arrayBuffer());
  const strip = await zip.file("strip.png")?.async("nodebuffer");
  const logo = await zip.file("logo.png")?.async("nodebuffer");
  if (!strip || !logo) throw new Error("The pass has no strip or logo image.");
  return { strip, logo };
}

try {
  const { slug, cookie } = await signupShop();
  if (!slug) throw new Error("The design shop could not be made.");

  const designPage = await fetch(`${base}/counter/design`, { headers: { cookie } });
  const designHtml = await designPage.text();
  check("the design page answers", designPage.status === 200, `status ${designPage.status}`);
  check("the design page shows the live card", designHtml.includes("Card design") && designHtml.includes("This is your card in Wallet"));
  check("the counter has a design link", (await (await fetch(`${base}/counter`, { headers: { cookie } })).text()).includes('href="/counter/design"'));

  const joined = await fetch(`${base}/api/demo/join`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Design Guest", shop: slug }),
  }).then(readJson);
  if (!joined.serial) throw new Error(joined.error || "The test join failed.");
  const serial = joined.serial;

  const start = await passFiles(serial, joined.token);
  const googleStart = Buffer.from(await (await fetch(`${base}/api/wallet/logo/${serial}?v=0`)).arrayBuffer());
  check("the pass starts with the drawn images", start.strip.length > 0 && start.logo.length > 0);

  const anon = await saveDesign("", { colors: { background: "#203040", foreground: "#F0F0F0", accent: "#FFAA00" } });
  check("a signed-out save is refused", anon.status === 401, `status ${anon.status}`);

  const bad = await saveDesign(cookie, { photo: "data:image/png;base64,AAAA" });
  check("a broken image is refused", bad.status === 400, bad.body.error || `status ${bad.status}`);

  const small = await saveDesign(cookie, { photo: dataUrl(solid(4, 4, [0, 255, 0, 255])) });
  check("a photo of the wrong size is refused", small.status === 400, small.body.error || `status ${small.status}`);

  const palette = { background: "#203040", foreground: "#F0F0F0", accent: "#FFAA00" };
  const colourSave = await saveDesign(cookie, { colors: palette });
  check(
    "a colour save is accepted",
    colourSave.status === 200 && colourSave.body.colors?.background === palette.background,
    colourSave.body.error || JSON.stringify(colourSave.body.colors ?? {}),
  );
  check("no photo is set yet", colourSave.body.photoUrl === null);

  const withColours = await passFiles(serial, joined.token);
  check("the colours change the strip", hash(withColours.strip) !== hash(start.strip));
  check("the colours change the drawn logo", hash(withColours.logo) !== hash(start.logo));

  const joinHtml = await (await fetch(`${base}/join/${slug}`)).text();
  check("the join page uses the new colour", joinHtml.includes("#203040"));

  const photoPng = png(750, 246, (x) => (x < 375 ? [200, 60, 40, 255] : [30, 90, 160, 255]));
  const photoSave = await saveDesign(cookie, { photo: dataUrl(photoPng) });
  check(
    "a photo save is accepted",
    photoSave.status === 200 && typeof photoSave.body.photoUrl === "string",
    photoSave.body.error || String(photoSave.body.photoUrl ?? ""),
  );

  const withPhoto = await passFiles(serial, joined.token);
  check("the photo changes the strip", hash(withPhoto.strip) !== hash(withColours.strip));
  check("the photo leaves the logo alone", hash(withPhoto.logo) === hash(withColours.logo));
  const stripSize = pngSize(withPhoto.strip);
  check("the strip is 375 by 123", stripSize.width === 375 && stripSize.height === 123, `${stripSize.width}x${stripSize.height}`);

  const photoFetch = await fetch(`${base}${photoSave.body.photoUrl}`);
  const photoBytes = Buffer.from(await photoFetch.arrayBuffer());
  check(
    "the photo is served as a PNG",
    photoFetch.status === 200 && photoFetch.headers.get("content-type") === "image/png",
    `status ${photoFetch.status}`,
  );
  check("the served photo is the uploaded one", photoBytes.equals(photoPng), `${photoBytes.length} bytes`);

  const designAfterPhoto = await (await fetch(`${base}/counter/design`, { headers: { cookie } })).text();
  check("the design page shows the saved photo", designAfterPhoto.includes(`/api/shop-assets/${slug}/photo`));

  const logoPng = solid(660, 660, [20, 200, 120, 255]);
  const logoSave = await saveDesign(cookie, { logo: dataUrl(logoPng) });
  check(
    "a logo save is accepted",
    logoSave.status === 200 && typeof logoSave.body.logoUrl === "string",
    logoSave.body.error || String(logoSave.body.logoUrl ?? ""),
  );

  const withLogo = await passFiles(serial, joined.token);
  check("the logo changes the pass mark", hash(withLogo.logo) !== hash(withColours.logo));
  check("the logo leaves the strip alone", hash(withLogo.strip) === hash(withPhoto.strip));
  const logoSize = pngSize(withLogo.logo);
  check("the pass logo is 50 by 50", logoSize.width === 50 && logoSize.height === 50, `${logoSize.width}x${logoSize.height}`);

  const googleEnd = Buffer.from(await (await fetch(`${base}/api/wallet/logo/${serial}?v=1`)).arrayBuffer());
  const googleSize = pngSize(googleEnd);
  check("the Google logo uses the shop logo", !googleEnd.equals(googleStart), hash(googleEnd));
  check("the Google logo is 1024 by 1024", googleSize.width === 1024 && googleSize.height === 1024, `${googleSize.width}x${googleSize.height}`);

  const remove = await saveDesign(cookie, { photo: null });
  check("the photo can be removed", remove.status === 200 && remove.body.photoUrl === null, remove.body.error || `status ${remove.status}`);
  const afterRemove = await passFiles(serial, joined.token);
  check("the plain strip comes back", hash(afterRemove.strip) === hash(withColours.strip));
  check("the logo stays after the photo is removed", hash(afterRemove.logo) === hash(withLogo.logo));

  const gone = await fetch(`${base}${photoSave.body.photoUrl}`);
  check("the removed photo is gone", gone.status === 404, `status ${gone.status}`);

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`Is the server running at ${base}?`);
  process.exit(1);
}
