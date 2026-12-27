# Kept Documentation Index

Central notes for architecture, AWS Amplify Gen 3 deployment, database migrations, email setup, and operational checks.

## Setup & Architecture Notes
- [Project Structure & Modules](project-structure.md) — Directory layout across `src/app`, `src/components`, `src/lib`, `migrations`, `scripts`, and `docs`.
- [AWS Amplify Gen 3 & Postgres Deployment](amplify-deployment.md) — Branch strategy (`preview` vs `main`), managed PostgreSQL via `@aws-amplifygen3/db-js`, RLS lockdown, environment variables, and production checklist.
- [Production Release Checklist](production-release-checklist.md) — Launch gates, first production DB setup, EventBridge cron wiring, smoke checks, and rollback steps.
- [Email From Your Own Domain](email.md) — `email_outbox`, Resend integration, and SPF/DKIM/DMARC verification.
- [Operations & Backups](operations.md) — Monitoring, error alerts, and operational links.
- [Amplify Postgres Backup & Restore Guide](postgres-backup-restore.md) — Logical `pg_dump` backups, test-restore drills, and emergency recovery for Amplify Postgres.
- [Product Roadmap](../ROADMAP.md) — Feature-by-feature build history.

## Feature Phase Notes
- [Phase 5 — Growth Loops](phase-5-architecture.md) — Private rating → Google review, referrals, and dated offers.
- [Phase 7 — Shared Card Engine](phase-7-architecture.md) — `CardFace` abstraction, coupon, and points cards.
- [Phase 7 — Wallet Card Kinds](phase-7-wallet-kinds.md) — Spin wheel, levels, prepaid balance, membership, and visit pack cards.
- [Phase 8.2 — Plans & Billing](phase-8.2-plans-and-billing.md) — Free 100-visit allowance, plan upgrade, and Dodo Payments integration.
- [Phase 8.3 — Card Design](phase-8.3-card-design.md) — Brand colors, studio presets, logo, and shop photo artwork.
- [Phase 8.4 — Free Card Design Service](phase-8.4-design-service.md) — Public `/design` request flow and `/design/inbox`.
- [Phase 9 — Hardening](phase-9-hardening.md) — Rate limits on public writes and multi-tenant isolation.
