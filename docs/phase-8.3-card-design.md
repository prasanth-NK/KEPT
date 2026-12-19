# Phase 8.3 plan: the card design

- Status: slice 8.3.1 (colours, logo, photo and the pass art) is built.
- Target: [ROADMAP.md](../ROADMAP.md) Phase 8, the row "Logo and photo design,
  done for the shop".
- Builds on: Phase 8 signup, the Shop form, the pass image layer.

---

## 1. What we set out to build

| Item | The brief |
| --- | --- |
| Self-serve | At signup: shop name, card colour, reward and a live card preview. |
| On the card | "Your logo, your colors, your reward and a photo of your shop behind the stamps." |
| Done for you | A free design service: shop details, a logo, up to three photos and an Instagram handle. They email the finished card in one working day. |
| Price | Free, on every plan including Free. |
| Google | The logo is the program logo on the Google Wallet card. |

The done-for-you service is a human workflow. It needs an inbox and a person to
draw the card, so it stays out of this slice.

---

## 2. Decisions

1. **Self-serve first.** The owner edits the design on `/counter/design`, next
   to the Shop page. Every change has a live preview.
2. **The browser makes the images.** A canvas crops and scales the upload to two
   fixed PNGs. The server never decodes an arbitrary photo or stores a 12 MB
   original.
3. **The server still checks.** It reads the PNG bytes and the header, accepts
   only 8-bit RGB or RGBA with no interlacing, and requires the exact size. A
   file with the wrong shape is refused with a clear message.
4. **Two pictures, not a gallery.** One logo and one photo. A second photo is a
   later slice.
5. **The photo sits behind the stamps.** A 55% wash of the card colour keeps the
   dots, the points bar and the coupon band easy to read.
6. **The logo is real.** It goes on the Apple pass as `logo.png`, and it replaces
   the drawn mark on the Google Wallet card. Google asks for a square PNG of at
   least 660 px; the stored logo is 660x660 with a 15% margin for its circle
   crop.
7. **A save rebuilds every card.** The same path as the Shop form: a new card
   version, a fresh pass and a push.
8. **The pictures are public.** Google fetches the logo itself, so
   `/api/shop-assets/{slug}/{kind}` serves the PNG with no session. The URL
   carries `?v=` so a change is not cached. Neither picture is a secret.
9. **PNG in the database.** The embedded Postgres holds the bytes as base64,
   like the rendered pass cache. No file system, no bucket, no image service.
10. **Store the PNG at the pass shape.** The photo is 750x246, the 2x Apple
    strip. The pass builds 1x, 2x and 3x from it.

---

## 3. Data

```sql
create table if not exists shop_assets (
  shop_id text not null references shops(id) on delete cascade,
  kind text not null check (kind in ('logo', 'photo')),
  png_base64 text not null,
  width integer not null,
  height integer not null,
  updated_ms double precision not null,
  primary key (shop_id, kind)
);
```

The size limits live in `src/lib/design.ts`:

| Picture | Size | Why |
| --- | --- | --- |
| Logo | 660x660 | Google's minimum; the 15% margin keeps the mark out of the circle crop. |
| Photo | 750x246 | The 2x Apple strip. The server scales it to 375x123 and 1125x369. |
| File | 1.2 MB | A canvas PNG of either size is well under it. |

---

## 4. Pages and routes

- `/counter/design` — the preview, colours, presets, logo and photo. The owner
  saves; a staff login sees the page and not the save button.
- `POST /api/counter/design` — owner only. Colours, then any picture. Rebuilds
  and pushes every card.
- `GET /api/shop-assets/{slug}/{kind}` — the public PNG. `?v=` makes it
  immutable; no `v` allows a five-minute cache.
- `/api/wallet/logo/{serial}` — now uses the shop logo when it exists, on the
  card colour, at 1024x1024.

The counter nav and the Shop page link to the new page.

---

## 5. The check

`npm run check:design` adds one test shop and one card on each run. It makes
PNGs in the script, the same way the browser does.

1. The design page answers and shows the live card.
2. A signed-out save gets 401.
3. A broken image and a 4x4 photo get 400.
4. A colour save changes the strip and the drawn logo, and the join page uses
   the new colour.
5. A photo save changes the strip, leaves the logo alone, and the strip is
   375x123.
6. The photo URL serves the exact PNG that was uploaded.
7. A logo save changes the pass mark and leaves the strip alone; the pass logo
   is 50x50 and the Google logo is 1024x1024.
8. A removed photo brings the plain strip back, the logo stays, and the old
   photo URL answers 404.

---

## 6. Out of scope

- The done-for-you design request at `/design`.
- A crop tool, zoom, filters and a photo gallery.
- Several designs, a history, or a preview per card count.
- Custom fonts and a logo on the join poster.
- A staff role that may edit the design. Only the owner saves.

---

## 7. Limits

- The photo is centre-cropped. A face at an edge can be cut.
- The logo is contained, not cropped, so a very wide logo shows small.
- A change reaches an installed pass when the push arrives, or when Wallet next
  checks. The pass cache is cleared at once.
- The design has no undo. The save button replaces the current design.
