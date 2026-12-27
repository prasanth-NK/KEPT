/**
 * Checks the shop owner's marketing view against a running server:
 *
 *   1. an announced offer makes a campaign and links it to the offer
 *   2. a connected iPhone Wallet pass counts in Wallet reach
 *   3. a staff visit after the send shows as a came-back signal
 *   4. marking the offer used shows beside the promotion
 *   5. the page renders the reach, growth and promotion blocks
 *
 * It uses the demo shop and makes a throwaway card. Run it only against a dev
 * server, because forcing a scheduled campaign is a dev-only route.
 *
 * Usage: node scripts/check-marketing.mjs [baseUrl]
 *        npm run check:marketing
 */
import JSZip from "jszip";

const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const email = process.env.DEMO_STAFF_EMAIL || "maya@marlow.test";
const password = process.env.DEMO_STAFF_PASSWORD || "stamps1234";

let failures = 0;

function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

function dayString(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

async function json(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

async function marketing(cookie) {
  return json(await fetch(`${base}/api/counter/marketing`, { headers: { cookie } }));
}

async function join(name, marketingOptIn = true) {
  const response = await fetch(`${base}/api/demo/join`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, marketingOptIn }),
  });
  return { status: response.status, body: await json(response) };
}

async function readCode(serial, token) {
  return json(
    await fetch(`${base}/api/cards/${encodeURIComponent(serial)}/code?token=${encodeURIComponent(token)}`),
  );
}

try {
  const login = await fetch(`${base}/api/staff/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const setCookie = login.headers.getSetCookie?.()[0] ?? login.headers.get("set-cookie") ?? "";
  const cookie = setCookie.split(";")[0];
  check("staff signs in", login.ok && cookie.startsWith("kept_session="), `status ${login.status}`);

  const signedOut = await fetch(`${base}/api/counter/marketing`);
  check("marketing needs a staff login", signedOut.status === 401, `status ${signedOut.status}`);

  // Older test cards are at their weekly cap, so they skip at once. Ten fresh
  // cards give the worker real sends to show progress on.
  for (let index = 0; index < 10; index += 1) {
    const extra = await join(`Worker Guest ${index + 1}`);
    if (!extra.body.serial) throw new Error(extra.body.error || "extra join failed");
  }
  check("fresh cards joined for the send", true);

  const before = await marketing(cookie);
  check("marketing API answers", before.days === 30 && Array.isArray(before.promotions), `days ${before.days}`);
  check("reach has card and Wallet counts", Number.isInteger(before.reach?.cards), JSON.stringify(before.reach));

  // Clear an offer left by an earlier run, so the new offer can go live.
  if (before.activeOffer) {
    const ended = await fetch(`${base}/api/counter/offers`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ action: "end", id: before.activeOffer.id }),
    });
    check("an old offer is ended first", ended.ok, `status ${ended.status}`);
  }

  const guest = await join("Check Marketing Guest");
  check("a test card joins", guest.status === 200 && Boolean(guest.body.serial), `status ${guest.status}`);
  if (!guest.body.serial) throw new Error(guest.body.error || "join failed");

  // Act like an iPhone that installed the pass and registered for updates.
  const download = await fetch(
    `${base}/api/passes/${encodeURIComponent(guest.body.serial)}?token=${encodeURIComponent(guest.body.token)}`,
  );
  check("the test card downloads a pass", download.ok, `status ${download.status}`);
  const zip = await JSZip.loadAsync(await download.arrayBuffer());
  const file = zip.file("pass.json");
  if (!file) throw new Error("The pass has no pass.json.");
  const pass = JSON.parse(await file.async("string"));
  const deviceId = `sim-marketing-${Date.now().toString(36)}`;
  const register = await fetch(
    `${base}/api/v1/devices/${deviceId}/registrations/${encodeURIComponent(pass.passTypeIdentifier)}/${encodeURIComponent(guest.body.serial)}`,
    {
      method: "POST",
      headers: {
        authorization: `ApplePass ${pass.authenticationToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ pushToken: `${deviceId}-push` }),
    },
  );
  check("the pass registers for updates", register.status === 201, `status ${register.status}`);

  const connected = await marketing(cookie);
  check(
    "the card is counted once",
    connected.reach.cards === before.reach.cards + 1,
    `${connected.reach.cards} vs ${before.reach.cards + 1}`,
  );
  check(
    "the connected pass adds Wallet reach",
    connected.reach.walletCards === before.reach.walletCards + 1,
    `${connected.reach.walletCards} vs ${before.reach.walletCards + 1}`,
  );
  check("the card is not counted twice in total", connected.reach.cards >= connected.reach.walletCards);

  const title = `Check 20% off ${Date.now().toString(36).slice(-4)}`;
  const createStarted = Date.now();
  const create = await fetch(`${base}/api/counter/offers`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({
      action: "create",
      title,
      details: "Show your card at the counter.",
      endsOn: dayString(Date.now() + 10 * 86_400_000),
      announce: true,
    }),
  });
  const createMs = Date.now() - createStarted;
  const created = await json(create);
  check("staff creates an offer and a message", create.status === 200 && Boolean(created.campaign?.id), created.error ?? `status ${create.status}`);
  if (!created.campaign?.id) throw new Error(created.announceError || created.error || "announce failed");
  check("the send request returns at once", createMs < 5000, `${createMs}ms`);
  check(
    "the send starts in the background",
    created.campaign.status !== "sent",
    created.campaign.status,
  );

  // If quiet hours pushed the send to the morning, make it due now. If it is
  // already due, the worker has started; forcing would only race it.
  if (created.campaign.send_at_ms > Date.now()) {
    const forceStarted = Date.now();
    const force = await fetch(`${base}/api/demo/campaigns`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: created.campaign.id }),
    });
    const forceMs = Date.now() - forceStarted;
    const forced = await json(force);
    check("the force request returns at once", force.ok && forceMs < 5000, `${forceMs}ms`);
    check("the force starts the worker", force.ok && forced.campaign?.status !== "sent", forced.campaign?.status ?? `status ${force.status}`);
  }

  // Poll like the progress bar does. It should see live counts, then a finish.
  let final = created.campaign;
  let sawSending = false;
  let sawProgress = false;
  const deadline = Date.now() + 300_000;
  while (Date.now() < deadline) {
    const response = await fetch(
      `${base}/api/counter/campaigns/${encodeURIComponent(created.campaign.id)}`,
      { headers: { cookie } },
    );
    if (response.ok) {
      const progress = await json(response);
      final = progress;
      const done = Number(progress.sent) + Number(progress.skipped) + Number(progress.failed);
      if (progress.status === "sending" && progress.total > 0) sawSending = true;
      if (done > 0 && done < progress.total) sawProgress = true;
      if (progress.status === "sent") break;
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  check("the background worker finishes the send", final?.status === "sent", final?.status ?? "time out");
  check(
    "the campaign reports a count for every card",
    Number.isInteger(final?.total) && final.total >= 1 &&
      final.sent + final.skipped + final.failed === final.total,
    `${final?.sent ?? 0} sent, ${final?.skipped ?? 0} skipped, ${final?.failed ?? 0} failed of ${final?.total ?? 0}`,
  );
  if (Number(final?.total) >= 20) {
    check("the worker shows live progress", sawSending && sawProgress, `sending ${sawSending}, partial ${sawProgress}`);
  }

  const audit = await json(
    await fetch(`${base}/api/demo/campaigns?id=${encodeURIComponent(created.campaign.id)}`),
  );
  check("each card got one message", audit.duplicates === 0, `${audit.duplicates ?? "?"} duplicate row(s)`);
  check(
    "one history row for each sent card",
    audit.sends === final?.sent,
    `${audit.sends ?? "?"} rows vs ${final?.sent ?? "?"} sent`,
  );

  // Put one delivered card back in the queue. The worker must retry it and
  // still keep one history row for that card.
  const retryResponse = await fetch(`${base}/api/demo/campaigns`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      id: created.campaign.id,
      retry: true,
      serial: guest.body.serial,
    }),
  });
  const retryBody = await json(retryResponse);
  check(
    "the test can put one card back in the queue",
    retryResponse.ok && retryBody.retrying === guest.body.serial,
    retryBody.error ?? `status ${retryResponse.status}`,
  );

  let retried = null;
  const retryDeadline = Date.now() + 30_000;
  while (Date.now() < retryDeadline) {
    const response = await fetch(
      `${base}/api/counter/campaigns/${encodeURIComponent(created.campaign.id)}`,
      { headers: { cookie } },
    );
    if (response.ok) {
      const progress = await json(response);
      if (progress.status === "sent" && Number(progress.failed) === 0) {
        retried = progress;
        break;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }

  check(
    "the worker retries the failed card",
    retried?.status === "sent" && retried.failed === 0,
    retried ? `${retried.sent} sent, ${retried.failed} failed` : "time out",
  );
  check(
    "the retry keeps the counts whole",
    retried && retried.sent + retried.skipped + retried.failed === retried.total,
    retried ? `${retried.sent + retried.skipped + retried.failed} of ${retried.total}` : "time out",
  );

  const retryAudit = await json(
    await fetch(`${base}/api/demo/campaigns?id=${encodeURIComponent(created.campaign.id)}`),
  );
  check(
    "the retry does not duplicate a send",
    retryAudit.duplicates === 0 && retryAudit.sends === retried?.sent,
    `${retryAudit.duplicates ?? "?"} duplicate row(s), ${retryAudit.sends ?? "?"} row(s) vs ${retried?.sent ?? "?"} sent`,
  );

  const code = await readCode(guest.body.serial, guest.body.token);
  const stamp = await fetch(`${base}/api/counter/stamp`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ memberCode: guest.body.memberCode, code: code.code }),
  });
  const stamped = await json(stamp);
  check("the test card visits after the message", stamp.status === 200 && !stamped.error, stamped.error ?? "ok");

  const use = await fetch(`${base}/api/counter/offers`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ action: "use", memberCode: guest.body.memberCode }),
  });
  const used = await json(use);
  check("the offer is marked used", use.status === 200 && used.ok === true, used.error ?? `status ${use.status}`);

  const after = await marketing(cookie);
  const promotion = after.promotions.find((row) => row.id === created.campaign.id);
  check("the promotion is listed", Boolean(promotion), promotion?.id ?? "missing");
  check("the promotion is linked to the offer", promotion?.offerTitle === title, promotion?.offerTitle ?? "missing");
  check("the promotion reached at least one card", promotion?.sent >= 1, `${promotion?.sent ?? 0} sent`);
  check("the promotion records the visit signal", promotion?.cardsVisited >= 1, `${promotion?.cardsVisited ?? 0} came back`);
  check("the visit is counted once, not once per send row", promotion?.visits === 1, `${promotion?.visits ?? 0} visits`);
  check("the promotion records offer uses", promotion?.offerUses >= 1, `${promotion?.offerUses ?? 0} used`);
  check("the live offer shows on the marketing view", after.activeOffer?.title === title, after.activeOffer?.title ?? "missing");
  check(
    "the 30-day message count includes the send",
    after.promotionMessages > before.promotionMessages,
    `${after.promotionMessages} vs ${before.promotionMessages}`,
  );
  check(
    "the 30-day offer count includes the use",
    after.offerUses > before.offerUses,
    `${after.offerUses} vs ${before.offerUses}`,
  );

  const page = await (await fetch(`${base}/counter/marketing`, { headers: { cookie } })).text();
  check(
    "the marketing page renders its blocks",
    /Wallet reach/.test(page) && /Promotion results/.test(page) && page.includes(title),
  );
  check("the page renders the growth block", /Last 30 days/.test(page) && /new cards/.test(page));

  const end = await fetch(`${base}/api/counter/offers`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ action: "end", id: created.offer.id }),
  });
  check("the test offer is ended", end.ok, `status ${end.status}`);

  // The new delivery table must follow a member delete, like every other row.
  const beforeDelete = {
    deliveries: Number(retryAudit.deliveries),
    sends: Number(retryAudit.sends),
  };
  const remove = await fetch(`${base}/api/demo/delete-card`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ serial: guest.body.serial, token: guest.body.token }),
  });
  const removed = await json(remove);
  check("the test card is deleted through the member path", remove.ok && removed.ok === true, removed.error ?? `status ${remove.status}`);

  const deletedAudit = await json(
    await fetch(`${base}/api/demo/campaigns?id=${encodeURIComponent(created.campaign.id)}`),
  );
  check(
    "a deleted card leaves no delivery row",
    Number(deletedAudit.deliveries) === beforeDelete.deliveries - 1 &&
      Number(deletedAudit.sends) === beforeDelete.sends - 1 &&
      deletedAudit.duplicates === 0,
    `${deletedAudit.deliveries ?? "?"} deliveries, ${deletedAudit.sends ?? "?"} sends`,
  );

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`Is the server running at ${base}?`);
  process.exit(1);
}
