# Phase 9 plan: hardening

- Status: slice 9.1 (rate limits on the public writes) is built.
- Target: [ROADMAP.md](../ROADMAP.md) Phase 9.
- Builds on: signup, join, the demo endpoints, the design upload and the login.

---

## 1. Why now

The README has said since Phase 2: "Put a limiter in front of signup, join, the
demo and counter endpoints before this goes public." Every public write path
now exists, so a script could make shops, cards or uploads by the thousand.

---

## 2. Rules

| Path | POSTs allowed | Window | Key |
| --- | --- | --- | --- |
| `/api/demo/*` | 120 | 1 minute | address + exact path |
| `/signup` | 20 | 10 minutes | address |
| `/join/{slug}` | 60 | 10 minutes | address + shop |
| `/staff/login` and `/api/staff/login` | 40 | 10 minutes | address |
| `/api/counter/design` | 60 | 10 minutes | address |

Only a POST counts. A GET, a page read and a pass download do not use a bucket.

The counter is not limited: a busy counter must not stop. The Dodo webhook is
not limited either: Dodo retries a failed delivery, and a limit would drop a
real payment event. The login keeps its old rule of 8 failed tries per email;
the new limit is a second guard per address.

---

## 3. Design

- `src/lib/rate-limit.ts` is a fixed-window counter in a `Map`. It is small, has
  no dependency and cannot fail open.
- `src/middleware.ts` picks the rule, makes a key from the rule, the address and
  the path, and counts. A full bucket answers:
  - an API path with `429` and a `Retry-After` header;
  - a form with a `303` back to its page and `?slow=1`.
- The signup, join and login pages show `Too many tries. Wait a minute...` for
  `?slow=1`. The form and its data stay on the page.
- The address comes from the first `x-forwarded-for` value, then `x-real-ip`,
  then `local`. **The proxy must replace this header, not append a value the
  client sent.** A spoofed header would make a fresh bucket for every request.
- The map is pruned when it grows past 20,000 keys.

---

## 4. The check

`npm run check:limits` uses a different test address for each burst, so a limit
does not spill into the other checks.

1. A normal join and a normal staff login still work.
2. 122 posts to `/api/demo/join`: 120 pass, the next is `429` with
   `Retry-After` and a clear message.
3. A second address joins at once.
4. A burst on the join form is redirected to `?slow=1` after 60 posts.
5. 70 page reads do not use the POST bucket.
6. A signup burst is redirected after 20 posts.
7. A full demo join bucket does not block `/api/demo/signup`.
8. The slow note shows on the join, signup and login pages.

---

## 5. Not done

- A shared store. The counts live in one process; a second instance starts
  empty. Use Redis or Postgres before a multi-instance deploy.
- Limits on the counter, the public pass download and the member page. The
  counter needs a high ceiling and a card cooldown already stops double stamps.
- A captcha, a proof of work or an allow list for a proxy.
- Backups, monitoring, error tracking and the legal review.
