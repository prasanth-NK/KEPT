/**
 * Checks the free design service against a running dev server:
 *
 *   1. the public page answers and offers the form
 *   2. a full request is stored and gets a reference
 *   3. bad email, no consent, a wrong logo and four photos are refused
 *   4. the private inbox needs the key
 *   5. the inbox shows the request and its pictures
 *   6. the pictures are private and come back byte for byte
 *   7. a request can be marked done, with the key only
 *   8. the design API has a rate limit
 *
 * The check uses the dev inbox key. It adds one request on each run.
 *
 * Usage: node scripts/check-design-request.mjs [baseUrl]
 *        npm run check:design-request
 */
import { deflateSync } from "node:zlib";

const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const stamp = Date.now().toString(36);
const inboxKey = "dev-inbox-key";
// Each run gets its own address, so the 20-a-run design limit does not fill up.
const checkIp = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;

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

async function post(path, body, headers = {}) {
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": checkIp, ...headers },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await readJson(response), headers: response.headers };
}

try {
  const page = await fetch(`${base}/design`);
  const pageHtml = await page.text();
  check("the design page answers", page.status === 200, `status ${page.status}`);
  check("the design page offers the form", pageHtml.includes("We'll design") && pageHtml.includes("Design my card"));
  check("the design page lists shop kinds", pageHtml.includes("Barber") && pageHtml.includes("Bakery"));
  check("the design page links to signup", pageHtml.includes('href="/signup"'));

  const logoPng = solid(660, 660, [20, 120, 220, 255]);
  const photoPng = png(1200, 800, (x) => (x < 600 ? [220, 90, 60, 255] : [50, 120, 90, 255]));

  const body = {
    shopName: `Design Request ${stamp}`,
    contactName: "Mira Maker",
    email: `design+${stamp}@shop.test`,
    shopKind: "Café",
    instagram: "marlow_test",
    reward: "A free test coffee",
    notes: "Warm colours, please.\nA photo of the counter.",
    consent: true,
    assets: [
      { kind: "logo", data: dataUrl(logoPng) },
      { kind: "photo", data: dataUrl(photoPng) },
    ],
  };

  const created = await post("/api/design", body);
  check(
    "a full request is accepted",
    created.status === 200 && /^D-[0-9A-F]{12}$/.test(created.body.reference ?? ""),
    created.body.error || created.body.reference,
  );
  const id = created.body.id;
  if (!id) throw new Error("The request did not save.");

  const noConsent = await post("/api/design", { ...body, consent: false });
  check("a request without consent is refused", noConsent.status === 400, noConsent.body.error);

  const badEmail = await post("/api/design", { ...body, email: "not-an-email" });
  check("a bad email is refused", badEmail.status === 400, badEmail.body.error);

  const smallLogo = await post("/api/design", {
    ...body,
    assets: [{ kind: "logo", data: dataUrl(solid(4, 4, [255, 255, 255, 255])) }],
  });
  check("a small logo is refused", smallLogo.status === 400, smallLogo.body.error);

  const fourPhotos = await post("/api/design", {
    ...body,
    assets: [1, 2, 3, 4].map(() => ({ kind: "photo", data: dataUrl(photoPng) })),
  });
  check("four photos are refused", fourPhotos.status === 400, fourPhotos.body.error);

  const badKind = await post("/api/design", { ...body, shopKind: "Spaceship" });
  check("an unknown shop kind is refused", badKind.status === 400, badKind.body.error);

  const noKey = await fetch(`${base}/design/inbox`);
  check("the inbox needs a key", noKey.status === 404, `status ${noKey.status}`);

  const wrongKey = await fetch(`${base}/design/inbox?key=wrong-key`);
  check("a wrong inbox key is refused", wrongKey.status === 404, `status ${wrongKey.status}`);

  const inboxUrl = `${base}/design/inbox?key=${encodeURIComponent(inboxKey)}`;
  const inbox = await fetch(inboxUrl);
  const inboxHtml = await inbox.text();
  check("the inbox answers with the key", inbox.status === 200, `status ${inbox.status}`);
  check(
    "the inbox shows the request",
    inboxHtml.includes(body.shopName) && inboxHtml.includes(body.email) && inboxHtml.includes(body.reward),
  );
  check("the inbox shows the note", inboxHtml.includes("Warm colours, please."));
  check("the inbox links the pictures", inboxHtml.includes(`/api/design/inbox/asset?id=${id}`));

  const logoAsset = await fetch(`${base}/api/design/inbox/asset?id=${id}&index=0&key=${inboxKey}`);
  const logoBytes = Buffer.from(await logoAsset.arrayBuffer());
  check(
    "the logo is served",
    logoAsset.status === 200 && logoAsset.headers.get("content-type") === "image/png" && logoBytes.equals(logoPng),
    `status ${logoAsset.status} · ${logoBytes.length} bytes`,
  );

  const photoAsset = await fetch(`${base}/api/design/inbox/asset?id=${id}&index=1&key=${inboxKey}`);
  const photoBytes = Buffer.from(await photoAsset.arrayBuffer());
  check(
    "the photo is served",
    photoAsset.status === 200 && photoBytes.equals(photoPng),
    `status ${photoAsset.status} · ${photoBytes.length} bytes`,
  );

  const noKeyAsset = await fetch(`${base}/api/design/inbox/asset?id=${id}&index=0`);
  check("a picture needs the key", noKeyAsset.status === 404, `status ${noKeyAsset.status}`);

  const doneBad = await post("/api/design/inbox", { id, key: "wrong-key" });
  check("mark done needs the key", doneBad.status === 401, `status ${doneBad.status}`);

  const done = await post("/api/design/inbox", { id, key: inboxKey });
  check("a request can be marked done", done.status === 200 && done.body.ok === true, done.body.error || `status ${done.status}`);

  const after = await (await fetch(inboxUrl)).text();
  check("the inbox shows it done", after.includes(body.shopName) && after.includes("Done"));

  const limitIp = "203.0.113.77";
  let limited = false;
  for (let index = 0; index < 21; index += 1) {
    const response = await fetch(`${base}/api/design`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": limitIp },
      body: "{}",
    });
    if (response.status === 429) {
      limited = true;
      break;
    }
    await response.text();
  }
  check("the design form is rate limited", limited, limited ? "429" : "no 429");

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`Is the server running at ${base}?`);
  process.exit(1);
}
