# KEPT motion: engineering spec

Mockups: `01-stamp-landing.html`, `02-reward-ready.html`, `03-prize-wheel.html`, `04-card-into-wallet.html` in this folder.
Shared code: `motion.js` (choreography), `spring.js` (a plain-JS port of `src/lib/motion/spring.ts`, same maths), `motion.css`, `tokens.css`, `base.css`, `brand.mjs` (name and logo, swappable).
No animation library. Everything uses the Web Animations API (transform and opacity) plus the existing `Spring` helper. `package.json` has no motion dependency and none is needed.

All shop names, members, codes and prizes shown are example data.

## Where motion can play

- Apple Wallet and Google Wallet passes are static images rendered by the OS. They cannot run our CSS or JS, so no custom animation plays inside a wallet pass. A pass can change its contents on update, nothing more.
- Stamp landing and reward ready therefore play on the staff counter (`src/components/counter/CounterPanel.tsx`, the current-card panel keyed by `state.at`, which already uses the `counter-pop` class) and on the customer's card web page (`src/app/card/[serial]/[token]/page.tsx`).
- The prize wheel plays on the customer's card web page (`src/components/SpinButton.tsx`, rendered by the card page).
- The card-into-wallet slide plays on the home page (`src/components/HomeStory.tsx`, rendered by `src/app/page.tsx`).

## Shared rules

- Animate `transform` and `opacity` only. Shadows are static, or change through a second element's opacity.
- Never block input. Animations are decorative overlays with `pointer-events: none`; buttons stay live during playback. A new stamp or tap cancels and restarts from the current state (the spring helper is interruptible).
- Reduced motion: when `prefersReducedMotion()` is true (or the demo's "Reduced motion" switch is on), skip the movement and show the final state with a 200 ms opacity fade of the stage. The result text and counts are always in the DOM for screen readers.
- Nothing loops. Each moment plays once per trigger.
- Easing tokens: ease-out `cubic-bezier(0.22, 1, 0.36, 1)`; ease-in-out `cubic-bezier(0.65, 0, 0.35, 1)`.

## 1. Stamp landing

- Trigger: the counter confirms a stamp (server action returns success), or the customer's card page receives an updated stamp count.
- Start: card at 5/8. End: 6/8.
- Duration: about 510 ms measured in headless Chrome (target under 700 ms).
- Steps:
  1. Stamp overlay (the shop's stamp colour, with a soft shadow) starts 46 px above the next slot at scale 1.55 and opacity 0.
  2. `Spring` (response 0.2 s, damping 1.0, no overshoot) drives one value from 1 to 0. Translate Y = -46·v px, scale = 1 + 0.55·v, opacity = min(1, 3·(1 − v)). "Landed" when v < 0.03.
  3. On touch (v < 0.12) the slot fill fades in and scales 0.82 → 1, 220 ms, ease-out.
  4. 230 ms after start, the count rolls 5 → 6 (old digit up and out, new digit up and in, 260 ms, ease-out), and "3 to go" becomes "2 to go".
  5. 40 ms after landing the stamp lifts away: translate Y 0 → -30 px, scale 1 → 1.25, opacity 1 → 0, 170 ms, ease-out.
- Properties: transform, opacity.
- Reduced motion: show 6/8 and the filled slot at once, 200 ms fade.
- Repo fit: `CounterPanel.tsx` current-card panel; reuse the `counter-pop` hook point. Same component or a small client wrapper on the card page.

## 2. Reward ready

- Trigger: the stamp that fills the card (count reaches the total).
- Start: 7/8. End: 8/8 with the banner "Reward ready: Free flat white".
- Duration: about 1,270 ms measured (target under 1,500 ms).
- Steps:
  1. Same press as moment 1 on the 8th slot (the starred slot).
  2. Count rolls 7 → 8; "1 to go" becomes "Reward ready".
  3. After the stamp lifts: one soft ring from the last slot, scale 0.8 → 1.9, opacity 0.7 → 0, 620 ms, ease-out (same idea as the existing `stamp-ring` keyframes in `globals.css`).
  4. Banner rises 8 px and fades in, 360 ms, ease-out, 60 ms delay.
  5. One sheen passes across the banner, 700 ms, ease-in-out, 260 ms delay. No confetti, no flashing.
- The Redeem button is present the whole time and clickable.
- Reduced motion: final state with banner, 200 ms fade.
- Repo fit: `CounterPanel.tsx` when `face.ready`; the card page reward state.

## 3. Prize wheel

- Server truth: `src/app/api/cards/[serial]/spin/route.ts` picks the prize by weight on the server, stores it, and returns `{ prize }`. The phone cannot choose it. `SpinButton.tsx` today spins a plain CSS `animate-spin` while waiting, refreshes after 600 ms, then swaps to the "You won" panel. The wheel never shows where it stopped.
- Design: start the spin only after the response arrives, and compute the end angle from the returned prize.
  - Segment i of N spans [i·360/N, (i+1)·360/N) degrees clockwise from the top. The pointer is at the top.
  - Target centre angle c = i·360/N + 180/N. The resting rotation is (360 − c) mod 360.
  - End rotation = current rotation rounded up to a full turn + 5 full turns + resting rotation (always forwards).
  - If the same prize label appears twice, land on the first matching segment.
  - If the request fails or returns 409 with an existing prize, show that prize without spinning.
- Trigger: customer taps "Spin the wheel" on a full Spin to win card; motion starts when the prize is returned.
- Duration: 4,200 ms spin + 320 ms result fade, about 4,550 ms measured. This is a customer moment, not a counter action.
- Easing: `cubic-bezier(0.16, 0.72, 0.12, 1)`: quick acceleration, long natural slow-down, no bounce past the prize.
- Pointer: small tick (rotate 0 → -9 → 0, 160 ms) each time a segment edge passes, read from the live transform.
- Result panel "You won · <prize>" fades in and rises 6 px, 320 ms, ease-out.
- Properties: transform (rotate), opacity.
- Reduced motion: jump to the final angle with the prize under the pointer and show the result, 200 ms fade.
- Example data: Kestrel Barbers wheel with Free cut and finish, 10% off, Free beard trim, 10% off, Free hot towel shave, 10% off. The server result in the mockup is "Free beard trim"; verified 0° from the pointer at the end.
- Repo fit: `SpinButton.tsx`. Replace the indeterminate `animate-spin` with a rotation driven to the computed angle after the fetch resolves. Prize labels come from the card's `spinPrizes` (2 to 6 prizes).

## 4. Card into wallet (home page)

- Trigger: the hero enters the viewport (IntersectionObserver, once). Replay button optional on the home page.
- Duration: about 1,500 ms measured.
- Steps:
  1. Start on the join page inside the phone, with the new Alder & Oat card (1/8).
  2. A copy of the card lifts and travels to its place in the wallet stack: 1,050 ms, 120 ms delay, `cubic-bezier(0.32, 0.72, 0, 1)`, with a slight -2° tilt mid-flight and a scale to the stack card's width.
  3. Join page fades out and scales to 0.98 while the wallet fades in, 420 ms, ease-in-out, 160 ms delay.
  4. The cards above move up 22 px and 14 px to make room and settle back, 1,100 ms, ease-in-out, 200 ms delay.
  5. "Added to Wallet" pill fades in and rises 8 px, 300 ms, ease-out.
- Properties: transform, opacity.
- Reduced motion: show the wallet with the card in place, 200 ms fade.
- This is a gentle hero moment. It plays once and does not loop. If a loop is ever wanted, keep it slow and stop it under reduced motion.
- Repo fit: `HomeStory.tsx` hero illustration.

## Verification done on the mockups

Headless Chrome at 390 px and 1280 px: start, middle and end frames captured (see `frames.png`); Play and Replay restart each moment; the Reduced motion switch and the OS `prefers-reduced-motion` setting both show the end state with a fade; no console errors. Measured durations: stamp about 0.51 s, reward about 1.27 s, wheel about 4.55 s, wallet about 1.5 s.
