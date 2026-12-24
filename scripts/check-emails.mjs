/**
 * End-to-end check for the three login emails, with no Resend account:
 *
 *   1. the real signup form makes a shop and sends a verification email
 *   2. the verification link confirms the address and works only once
 *   3. the forgot-password form sends a reset link
 *   4. the reset link sets a new password, signs out old sessions and works once
 *   5. the team page sends a staff invite
 *   6. the invite link creates the login and works once
 *   7. every message reached the fake provider and was marked sent in the outbox
 *
 * The script starts its own fake provider and dev server on free ports, uses a
 * clean database, and removes that database when all checks pass.
 *
 * Usage: npm run check:emails
 */
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createFakeEmailProvider } from "./fake-email-provider.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stamp = Date.now().toString(36);
const ownerEmail = `owner+${stamp}@email-check.test`;
const ownerPassword = "oldpass1234";
const ownerNewPassword = "newpass1234";
const shopName = `Email Check Shop ${stamp}`;
const inviteeEmail = `invitee+${stamp}@email-check.test`;
const inviteePassword = "invitepass1234";

let failures = 0;
let base = "";
let app = null;
let appLog = "";
let provider = null;
let dbDir = "";

function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readJson(response) {
  return response.json().catch(() => ({}));
}

function cookieFrom(response) {
  const raw = response.headers.getSetCookie?.()[0] ?? response.headers.get("set-cookie") ?? "";
  return raw.split(";")[0];
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function attr(tag, name) {
  const match = tag.match(new RegExp(`\\s${escapeRegExp(name)}="([^"]*)"`));
  return match?.[1] ?? "";
}

function decodeHtml(value) {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function findForm(html, requiredNames) {
  for (const match of html.matchAll(/<form\b[\s\S]*?<\/form>/gi)) {
    const form = match[0];
    if (requiredNames.every((name) => form.includes(`name="${name}"`))) return form;
  }
  return "";
}

function hiddenInputs(form) {
  const inputs = [];
  for (const match of form.matchAll(/<input\b[^>]*>/gi)) {
    const tag = match[0];
    if (attr(tag, "type") !== "hidden") continue;
    const name = attr(tag, "name");
    if (!name) continue;
    inputs.push({ name, value: decodeHtml(attr(tag, "value")) });
  }
  return inputs;
}

async function page(pathname, cookie = "") {
  const response = await fetch(`${base}${pathname}`, {
    redirect: "manual",
    headers: cookie ? { cookie } : {},
  });
  return {
    status: response.status,
    location: response.headers.get("location") ?? "",
    text: await response.text(),
  };
}

async function submitForm(pathname, requiredNames, fields, cookie = "", waitBeforePost = 0) {
  const opened = await page(pathname, cookie);
  if (opened.status !== 200) {
    return { ...opened, formFound: false };
  }

  const form = findForm(opened.text, requiredNames);
  if (!form) return { ...opened, formFound: false };

  if (waitBeforePost) await sleep(waitBeforePost);

  const body = new FormData();
  for (const input of hiddenInputs(form)) {
    if (!Object.hasOwn(fields, input.name)) body.append(input.name, input.value);
  }
  for (const [name, value] of Object.entries(fields)) body.append(name, value);

  const response = await fetch(`${base}${pathname}`, {
    method: "POST",
    body,
    redirect: "manual",
    headers: cookie ? { cookie } : {},
  });

  return {
    status: response.status,
    location: response.headers.get("location") ?? "",
    setCookie: cookieFrom(response),
    text: await response.text(),
    formFound: true,
  };
}

async function login(email, password) {
  const response = await fetch(`${base}/api/staff/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return { status: response.status, cookie: cookieFrom(response) };
}

async function waitForMessage(to, subjectStart) {
  for (let tryCount = 0; tryCount < 25; tryCount += 1) {
    const found = provider.messages.find(
      (message) =>
        message.to.toLowerCase() === to.toLowerCase() &&
        message.subject.startsWith(subjectStart),
    );
    if (found) return found;
    await sleep(200);
  }
  return null;
}

function emailLink(message, pathname) {
  const links = message.text.match(/https?:\/\/[^\s]+/g) ?? [];
  check(`${message.subject}: one link`, links.length === 1, `${links.length} link(s)`);
  if (links.length !== 1) return null;

  let url;
  try {
    url = new URL(links[0]);
  } catch {
    check(`${message.subject}: link is a URL`, false, links[0]);
    return null;
  }

  check(`${message.subject}: link uses the local app`, url.origin === base, url.origin);
  check(`${message.subject}: link path`, url.pathname === pathname, url.pathname);
  const token = url.searchParams.get("token") ?? "";
  check(
    `${message.subject}: token is 64 hex characters`,
    /^[a-f0-9]{64}$/.test(token),
    `${token.length} chars`,
  );
  return url;
}

async function outboxRow(to, kind) {
  const response = await fetch(`${base}/api/demo/outbox`);
  if (!response.ok) return null;
  const data = await readJson(response);
  return (data.emails ?? []).find(
    (row) => row.to_email === to.toLowerCase() && row.kind === kind,
  );
}

function checkDelivered(label, message) {
  check(`${label}: reached the fake provider`, Boolean(message), message?.subject ?? "missing");
  if (!message) return;
  check(`${label}: sender`, message.from === "Kept <hello@kept.test>", message.from);
  check(
    `${label}: API key`,
    message.authorization === "Bearer fake_resend_key",
    message.authorization || "missing",
  );
  check(
    `${label}: no production host`,
    !message.text.includes("again-loyalty.fly.dev"),
  );
}

async function checkOutboxSent(label, to, kind) {
  const row = await outboxRow(to, kind);
  check(`${label}: outbox marks it sent`, Boolean(row?.sent_ms), row ? `sent ${row.sent_ms}` : "missing");
  check(`${label}: outbox has no provider error`, Boolean(row) && !row.error, row?.error ?? "");
}

try {
  const providerPort = await freePort();
  let appPort = await freePort();
  if (appPort === providerPort) appPort = await freePort();

  base = `http://127.0.0.1:${appPort}`;
  dbDir = path.join(root, ".data", `email-check-${stamp}`);
  provider = createFakeEmailProvider();
  await provider.start(providerPort);

  const env = { ...process.env };
  delete env.NODE_ENV;
  Object.assign(env, {
    DATABASE_DIR: dbDir,
    PUBLIC_BASE_URL: base,
    RESEND_API_KEY: "fake_resend_key",
    EMAIL_FROM: "Kept <hello@kept.test>",
    RESEND_API_URL: `http://127.0.0.1:${providerPort}/emails`,
    SUPPORT_EMAIL: "help@example.com",
    NEXT_TELEMETRY_DISABLED: "1",
  });

  app = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", String(appPort)],
    { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] },
  );
  app.stdout.on("data", (chunk) => {
    appLog += chunk.toString();
  });
  app.stderr.on("data", (chunk) => {
    appLog += chunk.toString();
  });

  const startDeadline = Date.now() + 120_000;
  let ready = false;
  while (Date.now() < startDeadline) {
    if (app.exitCode !== null) break;
    try {
      const response = await fetch(`${base}/api/health`, {
        signal: AbortSignal.timeout(2_000),
      });
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      // The dev server is still compiling.
    }
    await sleep(1_000);
  }
  if (!ready) throw new Error("The local dev server did not become ready.");

  const inbox = await fetch(`http://127.0.0.1:${providerPort}/`);
  const inboxHtml = await inbox.text();
  check(
    "the fake provider inbox renders",
    inbox.ok && inboxHtml.includes("Fake email provider"),
    `status ${inbox.status}`,
  );

  // 1. The real signup form.
  const signup = await submitForm(
    "/signup",
    ["shopName", "ownerName", "email", "password", "kind"],
    {
      companyWebsite: "",
      shopName,
      ownerName: "Email Check Owner",
      email: ownerEmail,
      password: ownerPassword,
      kind: "stamps",
      reward: "A free email check coffee",
    },
    "",
    1_800,
  );
  check(
    "signup form creates a shop and redirects to its join page",
    signup.status === 303 && signup.location.startsWith("/join/"),
    `${signup.status} ${signup.location}`,
  );
  check(
    "signup signs the owner in",
    signup.setCookie.startsWith("kept_session="),
    signup.setCookie ? "session set" : "no session",
  );

  const verifyMail = await waitForMessage(ownerEmail, "Verify your email for");
  checkDelivered("verification email", verifyMail);
  check(
    "verification subject",
    verifyMail?.subject === "Verify your email for Kept.",
    verifyMail?.subject ?? "missing",
  );
  check(
    "verification copy has one full stop",
    Boolean(verifyMail?.text.includes("Confirm this email address for Kept. The link")) &&
      !verifyMail?.text.includes("Kept.."),
    verifyMail ? "copy checked" : "missing",
  );
  const verifyUrl = verifyMail ? emailLink(verifyMail, "/staff/verify") : null;
  await checkOutboxSent("verification email", ownerEmail, "verify");

  // 2. The verification link: GET previews, POST confirms.
  if (verifyUrl) {
    const preview = await page(verifyUrl.pathname + verifyUrl.search);
    check(
      "verification link does not consume on GET",
      preview.status === 200 && preview.text.includes("Confirm your email."),
      `status ${preview.status}`,
    );

    const verifiedPost = await submitForm(verifyUrl.pathname + verifyUrl.search, ["token"], {});
    const verifiedDone = verifiedPost.status === 303 ? await page("/staff/verify?done=1") : verifiedPost;
    check(
      "verification form confirms the address",
      verifiedPost.formFound &&
        verifiedPost.status === 303 &&
        verifiedPost.location.endsWith("/staff/verify?done=1") &&
        verifiedDone.text.includes("Email verified."),
      `status ${verifiedPost.status} ${verifiedPost.location}`,
    );

    const reusedVerify = await page(verifyUrl.pathname + verifyUrl.search);
    check(
      "verification link works only once",
      reusedVerify.status === 200 && reusedVerify.text.includes("This link is old."),
      `status ${reusedVerify.status}`,
    );
  }

  const counter = await page("/counter", signup.setCookie);
  check(
    "the owner session still works after the link",
    counter.status === 200,
    `status ${counter.status}`,
  );
  check(
    "the unverified banner is gone",
    !counter.text.includes("Email not verified"),
  );

  // 3. The real forgot-password form.
  const forgot = await submitForm("/staff/forgot", ["email"], { email: ownerEmail });
  check(
    "forgot-password form accepts the address",
    forgot.status === 200 && forgot.formFound,
    `status ${forgot.status}`,
  );

  const resetMail = await waitForMessage(ownerEmail, "Reset your password for");
  checkDelivered("password reset email", resetMail);
  check(
    "reset subject",
    resetMail?.subject === "Reset your password for Kept.",
    resetMail?.subject ?? "missing",
  );
  const resetUrl = resetMail ? emailLink(resetMail, "/staff/reset") : null;
  await checkOutboxSent("password reset email", ownerEmail, "reset");

  // 4. The reset link and form.
  if (resetUrl) {
    const resetPage = await page(resetUrl.pathname + resetUrl.search);
    check(
      "reset link opens the form",
      resetPage.status === 200 && resetPage.text.includes("Set a new password."),
      `status ${resetPage.status}`,
    );

    const token = resetUrl.searchParams.get("token") ?? "";
    const reset = await submitForm(resetUrl.pathname + resetUrl.search, ["token", "password"], {
      token,
      password: ownerNewPassword,
      confirm: ownerNewPassword,
    });
    check(
      "reset form redirects to sign in",
      reset.status === 303 && reset.location.includes("/staff/login?reset=1"),
      `${reset.status} ${reset.location}`,
    );

    const oldLogin = await login(ownerEmail, ownerPassword);
    check("the old password no longer signs in", oldLogin.status === 401, `status ${oldLogin.status}`);

    const newLogin = await login(ownerEmail, ownerNewPassword);
    check(
      "the new password signs in",
      newLogin.status === 200 && newLogin.cookie.startsWith("kept_session="),
      `status ${newLogin.status}`,
    );

    const staleCounter = await page("/counter", signup.setCookie);
    check(
      "reset signs out older sessions",
      staleCounter.status >= 300 &&
        staleCounter.status < 400 &&
        staleCounter.location.includes("/staff/login"),
      `${staleCounter.status} ${staleCounter.location}`,
    );

    const reusedReset = await page(resetUrl.pathname + resetUrl.search);
    check(
      "reset link works only once",
      reusedReset.status === 200 && reusedReset.text.includes("This link is old."),
      `status ${reusedReset.status}`,
    );

    // 5. The real team invite form, with the new owner session.
    const invite = await submitForm(
      "/counter/team",
      ["email", "role"],
      { email: inviteeEmail, role: "manager" },
      newLogin.cookie,
    );
    check(
      "team form sends the invite",
      invite.status === 200 && invite.text.includes(`Invite sent to ${inviteeEmail}.`),
      `status ${invite.status}`,
    );

    const inviteMail = await waitForMessage(inviteeEmail, "You are invited to");
    checkDelivered("staff invite email", inviteMail);
    check(
      "invite subject names the shop",
      inviteMail?.subject === `You are invited to ${shopName} on Kept.`,
      inviteMail?.subject ?? "missing",
    );
    check(
      "invite copy uses Kept without a double stop",
      Boolean(inviteMail?.text.includes("on Kept as manager.")) &&
        !inviteMail?.text.includes("Kept. as"),
      inviteMail ? "copy checked" : "missing",
    );
    const inviteUrl = inviteMail ? emailLink(inviteMail, "/staff/invite") : null;
    await checkOutboxSent("staff invite email", inviteeEmail, "invite");

    // 6. Open and accept the invite without a session.
    if (inviteUrl) {
      const invitePage = await page(inviteUrl.pathname + inviteUrl.search);
      check(
        "invite link opens without a login",
        invitePage.status === 200 &&
          invitePage.text.includes("Join the team.") &&
          invitePage.text.includes(inviteeEmail) &&
          invitePage.text.includes(shopName),
        `status ${invitePage.status}`,
      );

      const inviteToken = inviteUrl.searchParams.get("token") ?? "";
      const accepted = await submitForm(
        inviteUrl.pathname + inviteUrl.search,
        ["token", "password"],
        {
          token: inviteToken,
          name: "Invited Person",
          password: inviteePassword,
          confirm: inviteePassword,
        },
      );
      check(
        "invite form creates the login and redirects",
        accepted.status === 303 && accepted.location.includes("/staff/login?invite=1"),
        `${accepted.status} ${accepted.location}`,
      );

      const inviteeLogin = await login(inviteeEmail, inviteePassword);
      check(
        "the invited person can sign in",
        inviteeLogin.status === 200 && inviteeLogin.cookie.startsWith("kept_session="),
        `status ${inviteeLogin.status}`,
      );

      const inviteeCounter = await page("/counter", inviteeLogin.cookie);
      check(
        "the invited person sees the shop and their name",
        inviteeCounter.status === 200 &&
          inviteeCounter.text.includes(shopName) &&
          inviteeCounter.text.includes("Invited Person"),
        `status ${inviteeCounter.status}`,
      );
      check(
        "the invited person needs no extra verification",
        !inviteeCounter.text.includes("Email not verified"),
      );

      const team = await page("/counter/team", inviteeLogin.cookie);
      check(
        "the invited person has the manager role",
        team.status === 200 && team.text.includes("Invited Person") && team.text.includes("manager"),
        `status ${team.status}`,
      );

      const reusedInvite = await page(inviteUrl.pathname + inviteUrl.search);
      check(
        "invite link works only once",
        reusedInvite.status === 200 && reusedInvite.text.includes("This invite is closed."),
        `status ${reusedInvite.status}`,
      );
    }
  }

  // 7. A failed provider leaves an error in the outbox, and the form still works.
  provider.failNextRequest();
  const failedForgot = await submitForm("/staff/forgot", ["email"], { email: ownerEmail });
  check(
    "forgot-password still answers when the provider fails",
    failedForgot.status === 200 && failedForgot.formFound,
    `status ${failedForgot.status}`,
  );
  const outboxData = await readJson(await fetch(`${base}/api/demo/outbox`));
  const failedRow = (outboxData.emails ?? []).find(
    (row) => row.to_email === ownerEmail && row.kind === "reset" && row.error,
  );
  check(
    "a provider failure is recorded in the outbox",
    Boolean(failedRow?.error) && !failedRow?.sent_ms,
    failedRow?.error ?? "no error row",
  );

  // 8. Exactly three messages were delivered through the fake provider.
  check(
    "exactly three emails reached the fake provider",
    provider.messages.length === 3,
    `${provider.messages.length} message(s)`,
  );
  const verifyRow = (outboxData.emails ?? []).find(
    (row) => row.to_email === ownerEmail && row.kind === "verify" && row.sent_ms && !row.error,
  );
  const resetRow = (outboxData.emails ?? []).find(
    (row) => row.to_email === ownerEmail && row.kind === "reset" && row.sent_ms && !row.error,
  );
  const inviteRow = (outboxData.emails ?? []).find(
    (row) => row.to_email === inviteeEmail && row.kind === "invite" && row.sent_ms && !row.error,
  );
  check(
    "all three successful outbox rows exist",
    Boolean(verifyRow && resetRow && inviteRow),
    [verifyRow, resetRow, inviteRow].filter(Boolean).length.toString(),
  );
  check(
    "every successful outbox row is sent with no error",
    [verifyRow, resetRow, inviteRow].every((row) => row?.sent_ms && !row.error),
  );

  console.log(
    failures === 0
      ? "RESULT: all email checks passed"
      : `RESULT: ${failures} check(s) failed`,
  );
} catch (error) {
  failures += 1;
  console.error(`CHECK FAILED: ${error instanceof Error ? error.message : String(error)}`);
  if (appLog) console.error(appLog.split("\n").slice(-25).join("\n"));
} finally {
  if (app) {
    if (app.exitCode === null) {
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          app.kill("SIGKILL");
          resolve();
        }, 5_000);
        timer.unref?.();
        app.once("exit", () => {
          clearTimeout(timer);
          resolve();
        });
        app.kill("SIGTERM");
      });
    }
  }
  if (provider) await provider.stop();
  if (failures === 0) {
    await rm(dbDir, { recursive: true, force: true });
  } else if (dbDir) {
    console.error(`Test database kept for inspection: ${dbDir}`);
  }
  process.exitCode = failures === 0 ? 0 : 1;
}
