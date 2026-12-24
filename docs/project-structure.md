# Project Structure

```text
KEPT/
├── amplify.jsonc              # Amplify Gen 3 build, adapter, and backend config
├── next.config.ts             # Next.js config, Server Action allowedOrigins, security headers
├── package.json               # Scripts (dev, check, and 18+ verification suites) & deps
├── migrations/                # Ordered SQL migrations applied by Amplify Gen 3
│   └── 20261220001259_init_kept_schema.sql
├── docs/                      # Architecture, deployment, email, and operational notes
│   ├── README.md
│   ├── amplify-deployment.md
│   ├── project-structure.md
│   ├── email.md
│   ├── operations.md
│   └── phase-*.md
├── scripts/                   # End-to-end verification checks & volume backup scripts
└── src/
    ├── middleware.ts          # Same-origin CSRF checks & IP/path rate limiting
    ├── instrumentation.ts     # Server boot hooks
    ├── app/                   # Next.js App Router pages & Route Handlers
    │   ├── page.tsx           # Marketing homepage
    │   ├── cards/             # 8 loyalty card kinds showcase
    │   ├── features/          # Feature walkthrough
    │   ├── pricing/           # Plan pricing & 100-visit free tier
    │   ├── signup/            # Self-serve shop creation
    │   ├── design/            # Public "Free card design" intake & /design/inbox
    │   ├── join/[slug]/       # Customer QR / NFC join & Apple/Google pass download
    │   ├── card/[serial]/     # Customer live wallet card, rotating code, scratch & spin
    │   ├── rate/[id]/         # Private visit rating → Google review link for every rating
    │   ├── staff/             # Login, forgot/reset password, invite & email verify
    │   ├── counter/           # Staff till, branch selector, Happy Hour, analytics dashboard
    │   │                      # (/counter/dashboard, /shop, /design, /offers, /messages,
    │   │                      #  /marketing, /customers, /reviews, /team, /plan, /poster*)
    │   └── api/               # REST & Apple/Google Wallet pass endpoints + /api/health
    ├── components/            # UI modules (counter/, design/, staff/, site shell & forms)
    └── lib/                   # Core business logic & integrations
        ├── db.ts              # Amplify Managed Postgres (@aws-amplifygen3/db-js + pg) & PGlite fallback
        ├── counter.ts         # Stamp, coupon, points, spin, levels, prepaid, pack & Happy Hour rules
        ├── dashboard.ts       # Retention funnel, daily check-ins, revenue estimator & branches
        ├── webhooks.ts        # Signed outbound webhooks + webhook_deliveries logging
        ├── cards/             # Shared CardFace state engine & 8 card-type behaviors
        ├── pass/              # In-memory .pkpass zip & PKCS#7 signing
        ├── wallet/            # Apple APNs push & Google Wallet JWT generation
        ├── messages/          # Quiet hours, campaigns, automations & background delivery worker
        ├── growth/            # Post-visit triggers (referrals, ratings, 2nd-visit booster)
        ├── billing/           # Free 100-visit allowance & Dodo Payments webhooks
        └── motion/            # Website motion & interactive card helpers
```
