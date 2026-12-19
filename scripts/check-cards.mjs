/**
 * Stamp golden test and the shared CardFace check.
 *
 *   1. The stamp pass output must match the golden file, field for field.
 *   2. The stamp face must match the golden copy.
 *   3. The coupon pass and face must match their golden copy.
 *
 * URLs, card tokens and dates are normalised, so the golden file stays stable.
 * Run with --update only after you look at the new output.
 *
 * Usage: node scripts/check-cards.mjs [baseUrl] [--update]
 *        npm run check:cards
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import JSZip from "jszip";

const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const update = process.argv.includes("--update");
const goldenPath = new URL("./fixtures/cards.golden.json", import.meta.url);
const demoSerial = "marlow-demo";
const shopSlug = "marlow-coupon";
const offer = "20% off your first loaf";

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

function clean(value) {
  const text = JSON.stringify(value)
    .replace(/https?:\/\/[^/"\\\s]+\/card\//g, "{{base}}/card/")
    .replace(/\/card\/[^/"\\\s]+\/[a-f0-9]{16,}/g, "/card/{{serial}}/{{token}}")
    .replace(/\b\d{1,2} [A-Z][a-z]{2} \d{4}\b/g, "{{date}}");
  return JSON.parse(text);
}

function cleanFace(face) {
  // The coupon end date moves with the run. Keep it out of the golden text.
  return { ...face, endsMs: 0 };
}

async function passFor(serial, token) {
  const query = token ? `?token=${encodeURIComponent(token)}` : "";
  const response = await fetch(`${base}/api/passes/${encodeURIComponent(serial)}${query}`);
  if (!response.ok) throw new Error(`The pass for ${serial} did not build: ${response.status}`);
  const zip = await JSZip.loadAsync(await response.arrayBuffer());
  const file = zip.file("pass.json");
  if (!file) throw new Error(`The pass for ${serial} has no pass.json`);
  return JSON.parse(await file.async("string"));
}

async function faceFor(serial) {
  const response = await fetch(`${base}/api/demo/face?serial=${encodeURIComponent(serial)}`);
  if (!response.ok) throw new Error(`The face for ${serial} did not load: ${response.status}`);
  return readJson(response);
}

try {
  const reset = await fetch(`${base}/api/demo/reset`, { method: "POST" });
  check("demo card resets to 3 of 8", reset.ok, `status ${reset.status}`);

  const stampRaw = await passFor(demoSerial);
  const stampPass = clean({ description: stampRaw.description, storeCard: stampRaw.storeCard });
  const stampFace = cleanFace(await faceFor(demoSerial));

  check("the stamp face reads the classic copy", stampFace.kind === "stamps" && stampFace.value === "3", `${stampFace.value} ${stampFace.target}`);
  check("the stamp face says how many to go", stampFace.toGo === "5 to go", stampFace.toGo);
  check("the stamp face offers a stamp", stampFace.actionLabel === "Add a stamp", stampFace.actionLabel);
  check("the stamp pass header matches", stampPass.storeCard.headerFields[0]?.value === "5 to go", stampPass.storeCard.headerFields[0]?.value);
  check("the stamp pass primary field matches", stampPass.storeCard.primaryFields[0]?.value === "3 of 8", stampPass.storeCard.primaryFields[0]?.value);

  const joined = await fetch(`${base}/api/demo/join`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Golden Guest", shop: shopSlug }),
  }).then(readJson);
  if (!joined.serial) throw new Error(joined.error || "The coupon join failed.");

  const couponRaw = await passFor(joined.serial, joined.token);
  const couponPass = clean({ description: couponRaw.description, storeCard: couponRaw.storeCard });
  // Each new coupon gets a fresh member code. Keep it out of the golden text.
  for (const field of couponPass.storeCard.auxiliaryFields) {
    if (field.key === "code") field.value = "{{code}}";
  }
  const couponFaceRaw = await faceFor(joined.serial);
  const couponFace = cleanFace(couponFaceRaw);

  check("the coupon face is ready", couponFace.kind === "coupon" && couponFace.value === "Ready", `${couponFace.kind} ${couponFace.value}`);
  check("the coupon face shows the offer", couponFace.reward === offer, couponFace.reward);
  check("the coupon face offers one use", couponFace.actionLabel === "Use this coupon", couponFace.actionLabel);
  check("the coupon face keeps its end date", couponFaceRaw.endsMs > Date.now(), String(couponFaceRaw.endsMs));
  check("the coupon pass header matches", couponPass.storeCard.headerFields[0]?.label === "COUPON", couponPass.storeCard.headerFields[0]?.label);

  const actual = { stamp: { pass: stampPass, face: stampFace }, coupon: { pass: couponPass, face: couponFace } };

  if (update) {
    await mkdir(new URL("./fixtures/", import.meta.url), { recursive: true });
    await writeFile(goldenPath, `${JSON.stringify(actual, null, 2)}\n`);
    console.log(`wrote ${new URL(goldenPath).pathname}`);
  } else {
    const expected = JSON.parse(await readFile(goldenPath, "utf8"));
    const same = JSON.stringify(actual) === JSON.stringify(expected);
    check("the stamp pass and face match the golden file", JSON.stringify(actual.stamp) === JSON.stringify(expected.stamp));
    check("the coupon pass and face match the golden file", JSON.stringify(actual.coupon) === JSON.stringify(expected.coupon));
    if (!same) {
      console.log("--- expected ---");
      console.log(JSON.stringify(expected, null, 2));
      console.log("--- actual ---");
      console.log(JSON.stringify(actual, null, 2));
    }
  }

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`Is the server running at ${base}?`);
  process.exit(1);
}
