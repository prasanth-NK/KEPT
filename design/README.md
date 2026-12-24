# Design files

Approved mockups and motion previews for the UI redesign. Nothing here is imported or served by the app.

| Folder | What it holds | Status |
| --- | --- | --- |
| `mockups/html`, `mockups/png` | Every screen as HTML and an image: shared pieces (00), signup and setup (01 to 04), customer card and rating (05 to 07b), pricing (08, 09), join (10), campaigns (11 to 14), counter (20 to 37), home (40, 41), dashboard (50, 51) | Look approved 24 December 2026 |
| `mockups/tokens.css`, `base.css`, `brand.mjs` | Colours, type, spacing, shared styles, and the name and logo in one place | Look approved |
| `mockups/gen-*.mjs`, `render.mjs`, `*.py` | Scripts that made the mockups | Working files |
| `motion/` | Stamp, reward, prize wheel and wallet animations, with `spec.md` for building them | WIP, not yet approved |
| `motion/tools/` | Scripts used to test and record the animations | WIP |

## Before you use these

- The product name and logo are placeholders. They will change.
- Shops, customers and figures are invented examples.
- Several scripts use absolute paths under `/workspace/kept-design`, so they need editing to run elsewhere.
- Some of the older sheets in `mockups/sheets` are out of date. Where an image and a sheet differ, use the image in `mockups/png`.
- Tailwind scans the whole project for class names. If this folder is ever merged, add `@source not "../../design";` to `src/app/globals.css` so these files don't add unused styles.
- `motion/tools/page-source.canvas.tsx.txt` has `.txt` added so the app's type check ignores it.
