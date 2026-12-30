# StayDirect v9 — Progress Board

> Visible in VS Code at the repository root. Last updated: 2026-12-27 (after the v9 commit `49c7469`).
> Branch: `feature/staydirect-v9` · commit: `49c7469` · base: `799dcd5` (tag `v8.0.0-baseline`) · remote: none · push: **not done** · final assessment tag: **not created**

## Status at a glance

| Stage | What | Status |
| --- | --- | --- |
| A | Repository verification & preservation | Done — baseline `799dcd5` untouched, branch `feature/staydirect-v9` created |
| B | Functional corrections (money, dates, capacity, snapshots, tolerant search) | Done |
| C | Authentication & database (scrypt, token revocation, `sessions`, migration 004) | Done |
| D | Receipt, admin BI, profile drop-down, accessibility, translations | Done |
| E | Tests (12 new unit tests → 42; 12 Playwright journeys; fresh install; screenshots) | Done — all pass |
| F | Documentation (all files below) | Done |
| G | Audit & local commit | **Committed locally — `49c7469`** — `StayDirect v9 - Technical completion and academic readiness` |

## Verified figures (measured on the fresh seed DB and the code)

| Figure | Value |
| --- | --- |
| Views / components / stores | 10 / 18 / 9 |
| Route handlers | 64 in 10 routers + `GET /api/config`, `GET /api/health` |
| Tables / FKs / migrations | 25 (+`sqlite_sequence`) / 42 across 20 tables / 4 (`001`–`004`) |
| Unit & API tests | 42 / 42 pass (`api.test.js` 28, `migrations.test.js` 2, `v9.test.js` 12) |
| Browser journeys | 12 / 12 pass (`docs/test-results/e2e-results.json`, `ranAt 2026-12-27T06:19:09.465Z`) |
| Languages | 4 (en, fr, sw, ar) × 231 keys, 100 % each; Arabic RTL |
| Currencies / payment methods | 166 (`exchange_rates`, snapshot 2026-12-23) / 22 sandbox |
| Commission | 3 % of host subtotal, taxes excluded, zero guest fee |
| Seed data | 5 users, 9 listings (7 approved, 2 pending), 8 bookings (5 confirmed, 2 completed, 1 cancelled), 8 payments, 25 emails, 2 reviews, 3 coupons, 10 awards, 9 coin transactions |
| Screenshots | `docs/screenshots-v9/`: 26 PNG + 1 PDF + `manifest.json` |
| Assessment matrix | 84 rows: 82 PASS, 2 PARTIAL (R7.5 translation of secondary screens, R7.6 display currency in secondary tables) |

## Documentation files

| File | State |
| --- | --- |
| `README.md` | Updated — preview, features, stack, structure, setup, API, 25-table schema, 42-test + 12-journey testing, docs index, limitations |
| `docs/FINAL_REPORT.md` | Rewritten for v9 — 20 sections, current figures |
| `docs/ARCHITECTURE.md` | Current |
| `docs/DATABASE.md` | Current (columns verified with `PRAGMA table_info`) |
| `docs/INTERNATIONAL.md` | Current |
| `docs/TEST_REPORT.md` | Current — 42/42, 12/12, screenshot manifest |
| `docs/ASSESSMENT_MATRIX.md` | 84 rows, 82 PASS / 2 PARTIAL |
| `docs/V9_CHECKLIST.md` | All stages ticked |
| `docs/DEMO_GUIDE.md` | 5 / 10 / 15-minute scripts |
| `docs/CHANGELOG.md` | v1 → v9 |
| `docs/QA_PREP.md` | 71 questions (41 + 30), 26 exercises (E1–E26), lecturer appendix |
| `docs/REQUIREMENTS_PROMPT.md` | v1–v9 (v8 reconstructed and labelled) |
| `docs/GEO_DATA.md` | + v9 `/api/geo/destinations`, migrations 003–004 |
| `docs/GIT_PUSH_GUIDE.md` | Rewritten for `feature/staydirect-v9` |
| `docs/PHOTO_CREDITS.md` | Verified against the 28 photo files |
| `PROGRESS.md` | This file |

## Git

```bash
git log --oneline -3
# 49c7469 (HEAD -> feature/staydirect-v9) StayDirect v9 - Technical completion and academic readiness
# 799dcd5 (tag: v8.0.0-baseline, main) StayDirect v8 - Stable baseline before personalization
git status            # clean working tree
git remote -v         # empty — nothing pushed
```

The v9 commit is `49c7469` (80 files changed: 49 added, 31 modified, +6 896 / −631 lines). This file was updated with the hash in a small follow-up commit so that the v9 commit keeps its exact required message.

## What is deliberately NOT done (left for the author)

- [ ] Push to a remote (Gitee/GitHub) — see `docs/GIT_PUSH_GUIDE.md` (create empty repo, `git remote add origin …`, `git push -u origin feature/staydirect-v9`)
- [ ] Create the final assessment tag (`git tag -a v9.0.0-assessment -m "StayDirect v9 - assessed version"` then `git push origin v9.0.0-assessment`)
- [ ] Final screenshots into `docs/final-screenshots/` (git-ignored) if the assessment requires them separately from `docs/screenshots-v9/`
- [ ] Optional: merge `feature/staydirect-v9` into `main` so the default branch shows v9
- [ ] Oral defence rehearsal using `docs/DEMO_GUIDE.md` and `docs/QA_PREP.md` (not performed here)

## Known gaps carried in the docs (honest)

- Sandbox payments only (no real gateway), e-mail is an outbox, FX/tax data are indicative snapshots.
- R7.5 PARTIAL: secondary screens (rewards detail panels, partner listing form, some admin tables) show English.
- R7.6 PARTIAL: some secondary partner/admin tables show the base CNY amount.
- Headless Chromium only; no automated axe audit; SQLite single process; photo uploads are URLs or bundled samples.
- Translations and tax/regulation texts were not professionally reviewed.
