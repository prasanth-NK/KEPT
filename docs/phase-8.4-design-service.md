# Phase 8.4 plan: the free design service

- Status: built.
- Target: [ROADMAP.md](../ROADMAP.md) Phase 8, the row "Logo and photo design,
  done for the shop".
- Builds on: the card design, the rate limits and the private image storage.

---

## 1. What we set out to build

| Item | The brief |
| --- | --- |
| The offer | "Tell us about your shop and send your logo. We'll email you the finished card within 1 working day." |
| Fields | Shop name, your name, email, shop kind, logo, Instagram, up to 3 photos, reward, notes. |
| Logo | A PNG or JPG. No logo file? The Instagram profile is enough. |
| Photos | Up to 3: a chair, a counter, the work. One can go on the card. |
| Price | Free, no password needed. Nothing is set up or charged until the shop uses the card. |
| Reply | The finished card arrives by email. |

The drawing is done by a person. This slice builds the intake and the private
queue; it does not automate the drawing or the reply.

---

## 2. Decisions

1. **The app takes the request. A person draws and replies.** The operator
   answers from their own inbox, so no email provider and no new account.
2. **The form is public.** `/design` needs no login and no shop.
3. **The browser makes the pictures.** A logo is a 660x660 PNG with a 15%
   margin, like the card designer. A photo is a 1200x800 JPEG at low quality.
   The server checks the bytes and the size, so it never opens a 12 MB file.
4. **The pictures are private.** There is no public asset route. A picture is
   served only to the inbox, and only with the inbox key.
5. **One secret link.** `/design/inbox?key=...` lists the requests. The key is
   `DESIGN_INBOX_KEY`; outside production `dev-inbox-key` works, so the check
   can run. A wrong key answers 404.
6. **The inbox is not a login.** Anyone with the link sees every request, so the
   link stays with the operator. Rotate the key by changing the env value.
7. **A request is a row.** The shop fields and the pictures live in
   `design_requests`. The pictures are base64 inside one JSON column, so the
   insert is one statement. Up to 4 pictures: 1 logo and 3 photos.
8. **A reference for the shop.** A new request gets `D-` and the id in upper
   case. The shop can quote it in a reply.
9. **A limit on the form.** `/api/design` allows 20 requests per address in ten
   minutes, through the same limiter as signup.
10. **Mark done is the only state change.** New -> done. No drafts, no
    assignment, no notes from the operator in this slice.

---

## 3. Data

```sql
create table if not exists design_requests (
  id text primary key,
  shop_name text not null,
  contact_name text not null,
  email text not null,
  shop_kind text not null,
  instagram text,
  reward text,
  notes text,
  status text not null default 'new' check (status in ('new', 'done')),
  assets jsonb not null default '[]'::jsonb,
  created_ms double precision not null,
  done_ms double precision
);

create index if not exists design_requests_created_idx
  on design_requests (status, created_ms desc);
```

One asset is `{ kind: "logo" | "photo", mime: "image/png" | "image/jpeg", data }`.
Limits: 1.2 MB a picture, 3.5 MB together, 1 logo and 3 photos.

---

## 4. Pages and routes

| Page or route | Who | What |
| --- | --- | --- |
| `/design` | anyone | The form, the sample card and the offer. |
| `/design/inbox?key=...` | operator | New and done requests, pictures, Mark done. |
| `POST /api/design` | anyone | Validates and stores the request. |
| `POST /api/design/inbox` | operator | Marks one request done. |
| `GET /api/design/inbox/asset` | operator | One picture, private and no-store. |

The home page and the signup page link to `/design`.

---

## 5. The check

`npm run check:design-request`:

1. The page answers and shows the offer, the kinds and the signup link.
2. A full request is stored and gets a `D-` reference.
3. No consent, a bad email, a small logo, four photos and an unknown kind are
   refused with 400.
4. The inbox answers 404 without a key and with a wrong key.
5. With the dev key, it shows the shop, email, reward, notes and picture links.
6. The logo and the photo come back byte for byte; a picture without the key
   answers 404.
7. Mark done needs the key (401) and works with it.
8. The design API gets 429 after 20 posts from one address.

Each run uses a new test address, so the 20-a-run limit does not fill up.

---

## 6. Limits

- A person must answer every request. Nothing alerts them; the inbox is checked
  by hand.
- No email is sent by the app: no confirmation, no status update, no finished
  card. The operator replies from their own inbox.
- A daily timer deletes requests 90 days after the last contact. The inbox
  also cleans on open, so the promise holds even after a quiet period.
- Pictures are not moderated or scanned. The operator sees them before a card is
  drawn.
- The logo must be 660x660 and the photos are centre-cropped at 1200x800. There
  is no crop or zoom step on this form.
- One request is one shop. A chain sends one per shop.
- The inbox key is a link secret, not a user login. A shared link leaks every
  request.
