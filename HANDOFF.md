# MBAAntisocial — Handoff

**As of:** 23 December 2026 · **Version:** 0.4.0 · **Branch:** `claude/charming-allen-6rl3or`

This is the document to read first if you are taking over the platform: what it is,
how to run and ship it, how it is built, how to operate it, and what is left to do.
The README goes deeper on design decisions; `INSTALL.md` is a click-by-click setup
for a fresh Windows machine.

---

## 1. What it is

A campus-only platform for MBA students, built around placement prep. Each institute
is a closed campus: students sign in with their institute email and only ever see
their own campus. The main areas:

| Area | What people do there |
| --- | --- |
| **Placements** | Season mode: countdown, company visits, and a short plan for today; a page per company with everything the campus knows about it; track applications and interview rounds (Pipeline); share and read interview questions by company (Interview Intel); compare anonymous offers (Offer Intel); keep a contact book (Black Book); browse opportunities |
| **Prep** | Book mock interviews with seniors, who publish slots and give rubric feedback; practise with an AI interviewer; get a resume roasted by AI; tasks with recurring habits; case competitions |
| **Campus** | Feed and Q&A, direct messages (opened by a completed session), study rooms, a resource library, anonymous whispers, a syndicate for splitting costs, standings |
| **Institute** | Campus report for the placement office; moderation queue; the admin console |
| **Game layer** | XP, levels, a daily goal, three daily quests and a chest, streaks with shields, achievements, a season path, a weekly league, and celebrations — modelled on the habit loops of language-learning apps, with an original mascot and art |

Roles: `student` (first-year), `mentor` (shown as Senior — can host mocks), `alumni`,
`moderator`, `placement_office`, `admin`.

## 2. State at handoff

**Works and is tested:** everything listed above, on desktop and phone, in light and
dark mode, installable as an app (PWA).

| Check | Result |
| --- | --- |
| Typecheck, lint (with React Compiler rules) | Clean |
| Unit and integration tests | 89 passing |
| End-to-end tests (Playwright, desktop + Pixel 7) | 25 passing |
| Production dependency audit | 0 known vulnerabilities |
| Load test (version 0.3.0), 25 signed-in clients, one local server | 220–350 req/s on the main APIs, p99 90–180 ms; home page 96/s, p99 520 ms; 0 errors |
| Lighthouse (version 0.3.0) | Accessibility and best practices 100; performance 92–100 (75 on the slowest phone profile) |

**Built but not yet tried for real:** push on a physical Android phone and iPhone; a live
PostHog project; live Gemini calls through the new AI limits. Tests cover each with
stand-ins. Try all three on staging before students do.

**Not yet proven in the real world:** it has not run in production with real students,
had an outside security test, or been load-tested on the production deployment.
See §10.

## 3. Run it locally

Needs Node 20.9+ (22 recommended) and MongoDB 7 (Docker is easiest).

```bash
docker run -d -p 27017:27017 --name mba-mongo mongo:7
```

```bash
cp .env.example .env.local    # then set AUTH_SECRET (npx auth secret)
```

```bash
npm install
```

```bash
npm run seed    # demo campus; every account's password is seedpassword123
```

```bash
npm run dev     # http://localhost:3000
```

Demo accounts:

| Account | Role |
| --- | --- |
| `sneha@iima.ac.in` | First-year with bookings, tasks, a pipeline |
| `priya@iima.ac.in` | Senior who hosts mocks |
| `ananya@iima.ac.in` | Senior and moderator |
| `placements@iima.ac.in` | Placement office — campus report |
| `admin@iima.ac.in` | Admin — asks for two-step setup on first visit to `/admin` |
| `kabir@iima.ac.in` | Alum waiting to be confirmed by an admin |
| `rohan@iimb.ac.in` | Another campus (IIM Bangalore) — sees none of the above |

## 4. Ship it to production

Recommended: **Vercel** for the app, **MongoDB Atlas** for the database. A Docker
image and `docker-compose.yml` exist for any other host.

1. **Database.** Create an Atlas cluster (a paid tier, for backups), a database user,
   and allow Vercel's IPs (or `0.0.0.0/0` with a strong password). Copy the
   `mongodb+srv://` string.
2. **App.** Import the GitHub repository into Vercel and set the environment
   variables (§5). Deploy.
3. **Schema.** From your machine, with `MONGODB_URI` pointing at production:
   ```bash
   npm run db:migrate && npm run db:indexes
   ```
   Repeat on every deploy that adds a migration or index. Version 0.4.0 adds two.
   Afterwards, alumni who only ticked the box at sign-up cannot post referrals until
   you confirm them: `/admin` → People → **Unconfirmed alumni**.
4. **First admin.** Register your own account, then in Atlas set `role: "admin"` on
   your user document. From then on, manage roles in `/admin`.
5. **Domain.** Add your domain in Vercel; set `APP_URL` to `https://your-domain`.
6. **Email.** In Resend, verify your domain (SPF and DKIM records) so mail is not
   flagged as spam; set `RESEND_API_KEY` and `EMAIL_FROM`.
7. **Reminders hourly.** In GitHub → Settings → Secrets and variables → Actions, add
   `APP_URL` and `CRON_SECRET` (same value as in Vercel). Vercel's free plan only runs
   crons daily; the GitHub workflow runs them hourly.
8. **Monitoring.** Point an uptime monitor at `https://your-domain/api/health`; set the
   Sentry DSNs and route alerts to a person.

## 5. Environment variables

Full list with comments in `.env.example`. Validated at boot by `src/lib/env.ts`,
which fails with a readable message.

| Variable | Needed | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | **Required** | Database |
| `AUTH_SECRET` | **Required** | Signs sessions. 32+ chars. Rotating it signs everyone out |
| `DATA_ENCRYPTION_KEY` | **Set in production** | Encrypts two-step secrets. Keep separate from `AUTH_SECRET`; never rotate without a re-encryption plan |
| `APP_URL` | **Set in production** | Public `https://` origin |
| `CAMPUS_EMAIL_DOMAINS` | **Set in production** | `iima.ac.in=IIM Ahmedabad,…` — binds a domain to its campus. Required for single sign-on |
| `ALLOWED_EMAIL_DOMAINS` | Recommended | Who may register at all |
| `APP_TIME_ZONE` | Recommended | Default `Asia/Kolkata`; when "today" rolls over |
| `RESEND_API_KEY`, `EMAIL_FROM` | Recommended | Email; turns on address confirmation |
| `CRON_SECRET` | Recommended | Authenticates the digest and reminder jobs |
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | Recommended | Error tracking (server, browser) |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | Optional | Readable stack traces (source maps at build) |
| `UPSTASH_REDIS_REST_URL`, `_TOKEN` | When >1 instance | Shared rate limits |
| `AUTH_GOOGLE_ID`, `_SECRET` | Optional | "Continue with Google". Redirect URI `<APP_URL>/api/auth/callback/google` |
| `AUTH_MICROSOFT_ENTRA_ID_ID`, `_SECRET`, `_ISSUER` | Optional | "Continue with Microsoft". Redirect URI `<APP_URL>/api/auth/callback/microsoft-entra-id` |
| `GOOGLE_GENERATIVE_AI_API_KEY`, `GEMINI_MODEL` | Optional | AI interview and resume roast. Pin the model id |
| `AI_DAILY_LIMIT_PER_PERSON`, `AI_MONTHLY_LIMIT_PER_CAMPUS` | Optional | Bound the AI bill. Default 60 a day and 10,000 a month |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Recommended | Push notifications. `npx web-push generate-vapid-keys`; never change them later, or every device stops receiving |
| `POSTHOG_KEY`, `POSTHOG_HOST` | Optional | Product analytics, without names or emails |
| `CLOUDINARY_*` | Optional | File uploads |
| `PUSHER_*`, `NEXT_PUBLIC_PUSHER_*` | Optional | Realtime messages and notifications |

## 6. How it is built

**Stack:** Next.js 16.4 (App Router, `proxy.ts`), React 19.2, TypeScript, MongoDB via
Mongoose 9, Auth.js 5 (pinned beta), Zod 4, Vercel AI SDK with Gemini, Resend,
Pusher, Cloudinary, web-push, Sentry, Playwright, migrate-mongo.

> **Read first:** `AGENTS.md`. This Next.js version differs from older ones (for
> example, `middleware.ts` is now `proxy.ts`). The bundled docs are in
> `node_modules/next/dist/docs/`.

```
src/
  app/(auth)/        sign-in, register, password reset, email confirmation
  app/(app)/         the signed-in app, one folder per page (38 pages in all)
  app/api/           59 API routes, all through one wrapper
  components/        ui/ (primitives), layout/, game/, security/, auth/, …
  lib/
    api/handler.ts   route() — auth, roles, two-step, validation, rate limits, errors
    auth.ts          Auth.js: providers, SSO sign-in rules, token refresh
    auth.config.ts   edge-safe half: session shape, page protection
    security/        two-factor.ts, secret-box.ts, sessions.ts
    admin/           people, competitions, engagement — the admin rules
    notify/          notification channels (realtime, email, push)
    push/            devices, and sending to them
    ai-usage/        AI limits and the usage report
    analytics/       what is counted, and where it goes
    companies/       the company page and directory
    season/          season dates, visits, and today's plan
    jobs/            reminder rules
    game/            XP, levels, quests, achievements, season path
    observability/   Sentry setup and reportError()
  models/            27 Mongoose models
  proxy.ts           page protection; session cookie renewal on page loads only
migrations/          data migrations (migrate-mongo)
scripts/             seed, index sync, load test
tests/               unit + integration (node:test)
e2e/                 Playwright
```

**The seams that matter** — each is the one place to change a whole behaviour:

| Seam | What it owns |
| --- | --- |
| `route()` in `src/lib/api/handler.ts` | Every API request: session → the caller rebuilt from the database (never trusted from the token) → role checks → two-step step-up for admin/moderator routes → input validation → rate limit → uniform JSON errors |
| `notify()` in `src/lib/notifications.ts` | Every notification: preferences, the in-app record, then each channel in `CHANNELS` |
| `award()` in `src/lib/gamification.ts` | Every point and XP grant, idempotent per entity via a unique index |
| `recordAudit()` in `src/lib/audit.ts` | The append-only audit log; never throws |
| `reportError()` in `src/lib/observability/report.ts` | Errors to logs and Sentry |
| `REGISTRY` in `src/lib/sso.ts` | Sign-in providers |
| `aiMeter.run()` in `src/lib/ai-usage/meter.ts` | Every AI call: limits before, usage after |
| `COMPANY_SOURCES` in `src/lib/companies/sources.ts` | What a company page shows |
| `PLAN_RULES` in `src/lib/season/plan.ts` | What today's plan can suggest |
| `track()` in `src/lib/analytics/track.ts` | Every analytics event, opt-out included |
| `REMINDER_RULES` in `src/lib/jobs/reminders.ts` | What reminders exist |

**Data model, briefly:** `User` (profile, role, campus, preferences, game state,
two-step), `InterviewSlot` (mock sessions and feedback), `Application` (pipeline and
rounds), `InterviewQuestion`, `Offer`, `Post`, `Message`, `StudyRoom` and
`RoomMessage`, `Resource`, `Task`, `CaseComp`, `Job`, `Bounty`, `Whisper`, `Contact`,
`Report`, `Notification`, `LedgerEntry` (every point earned — also the activity
history behind engagement), `PlacementSeason`, `CompanyVisit`, `AiUsage`,
`AiQuotaCounter`, `PushSubscription`, `AuditLog`, `ReminderLog`, `StepUp`.

## 7. Security model

- **Campus isolation.** Every query is filtered by the caller's campus. This is
  application code, so it is tested from outside: `e2e/isolation.spec.ts` signs in as
  another campus, reads every endpoint looking for this campus's people, and tries to
  reach this campus's records by id. **Add every new read endpoint to its list.**
- **Authority comes from the database, not the token.** The session token proves who
  you are; your role, suspension and campus are read fresh on every request.
- **Two-step verification** (authenticator app + 10 recovery codes). Required for
  admins and moderators: their routes need a code entered in this session within 12
  hours. The grant is stored server-side against the session's id, so it cannot be
  forged from the browser. Secrets are encrypted at rest; codes work once.
- **Sessions.** 30-day signed tokens. "Sign out everywhere", a password change, or a
  suspension refuses every older token at once.
- **Sign-in.** Rate-limited per IP; one error message for wrong email or password (no
  account probing); email confirmation when Resend is set; SSO only for verified
  emails on campus-bound domains.
- **Headers.** Strict Content Security Policy, HSTS over HTTPS, frame and referrer
  policies (`next.config.ts`).
- **Audit log.** Role changes, suspensions, two-step changes, sign-outs, report
  resolutions, hidden content, competition edits, SSO joins, password resets, account
  deletions — who, what, when, why. The model refuses edits.
- **Privacy.** Account export and deletion in Profile; anonymous features store only
  what moderation needs; Sentry receives no cookies, bodies, query strings or user
  details; engagement and AI usage show aggregates only; analytics gets a pseudonym,
  campus and role, and nothing typed.
- **Push addresses** are accepted only on the browser makers' own hosts, so nobody can
  make the server call an address of their choosing.
- **Referrals.** Only alumni an admin has confirmed can post them.
- **Supply chain.** CI fails on a high-severity advisory in production
  dependencies; Dependabot opens grouped weekly updates; CodeQL scans each pull
  request and weekly.

## 8. Operating it

**Routine**

| When | Do |
| --- | --- |
| Every deploy with schema changes | `npm run db:migrate && npm run db:indexes` |
| Weekly | Merge Dependabot updates after CI passes; glance at Sentry and Engagement |
| Each new campus | Add its domain to `CAMPUS_EMAIL_DOMAINS` (and `ALLOWED_EMAIL_DOMAINS`); make one person its admin |
| Quarterly | Test a backup restore into a scratch cluster |

**Common requests**

| Situation | What to do |
| --- | --- |
| Someone lost their phone (two-step) | They use a recovery code, or an admin: `/admin` → People → **Sign-in** → **Reset two-step** (needs a reason; signs them out) |
| Lost or shared laptop | The person: Profile → Security → **Sign out everywhere**. Or an admin: People → **Sign-in** → **Sign out everywhere** |
| Abusive account | `/admin` → **Suspend** with a reason. Immediate; content stays for review |
| Content reported | `/moderation` (moderators and admins) |
| "Who changed this?" | `/admin` → Audit log; filter, or export CSV |
| Is the batch using it? | `/admin` → Engagement |
| Placement season begins | Placement office: **Season** → **Season dates**, then **Add a visit** for each company |
| An alum cannot post a referral | `/admin` → People → **Unconfirmed alumni** → **Confirm** |
| "Used today's AI replies" | Resets at midnight campus time. `/admin` → AI usage shows the month; raise the limits in the environment |
| Reminders not arriving | Check the GitHub "Reminders" workflow runs and its secrets; call `/api/cron/reminders` with `Authorization: Bearer <CRON_SECRET>` and read the JSON counts; check Resend's log |
| "Too many attempts" at sign-in | The per-IP limit (10 per 15 min). Waits out; with several servers, set the Upstash keys |
| Rotate `AUTH_SECRET` | Everyone is signed out; nothing else changes (as long as `DATA_ENCRYPTION_KEY` is set) |

**Where to look when something breaks:** Sentry; the host's logs (every server error is
one JSON line); `/api/health` (reports the database).

## 9. Testing and CI

```bash
npm run verify            # typecheck → lint → unit tests → build
```

```bash
TEST_MONGODB_URI=mongodb://127.0.0.1:27017/mba-antisocial-test npm test   # + database tests
```

```bash
npm run build && npm run test:e2e    # reseeds the database in MONGODB_URI
```

```bash
npm run load-test                    # against a running build; fails over budget
```

GitHub Actions on every push: **verify** (audit, typecheck, lint, all tests, build)
and **e2e** (migrations, build, Playwright on desktop and phone). Plus CodeQL, an
hourly reminders job, and Dependabot.

E2E tips: tests reuse sessions saved by `e2e/global-setup.ts` rather than signing in
each time; against a long-running local server, restart it between runs or the
(correct) sign-in rate limit will trip.

## 10. Known limits and what is not built

- **Billing.** There is no way to charge an institute yet. Needs a decision on
  provider (Razorpay suits Indian institutes; Stripe otherwise) and pricing model
  (per campus per year is the norm).
- **Push on iPhone** needs the app added to the Home Screen first; that is Apple's rule.
- **Alumni confirmation is manual,** one person at a time. Matching against an uploaded
  register is not built.
- **SAML and SCIM.** SSO is Google and Microsoft (OIDC). A SAML-only institute needs an
  OIDC bridge; accounts are created at first sign-in, not pushed from a directory.
- **Meeting links.** Seniors paste a standing room link; no Meet/Zoom API integration.
- **Uploads** are capped at 4 MB (serverless body limit); bigger files are shared as
  links.
- **Rate limits** are per server instance unless the Upstash keys are set.
- **Auth.js is a beta release** (pinned exactly). Upgrade deliberately, with the E2E
  suite.
- **Not externally verified:** no penetration test, no production load test, no real
  users yet.

## 11. Recommended next steps

In order:

1. **Before the first campus:** set every "Set in production" variable; Atlas on a
   paid tier with backups, and one restore actually tested; a staging deployment
   (a second Vercel project and database) to try releases on; Resend domain
   verification.
2. **Legal (India).** Terms and privacy reviewed by counsel for the DPDP Act 2023; a
   data processing agreement institutes can sign; a named grievance officer; a breach
   notification procedure. Pages exist at `/legal/terms` and `/legal/privacy`.
3. **Pilot one campus** for 4–6 weeks. Watch Engagement weekly; collect feedback in
   person.
4. **During the pilot:** an outside penetration test; a load test against the
   production deployment; billing.
5. **Then:** the remaining SSO protocols if an institute needs them, and
   institute-level branding.

## 12. Accounts the owner holds

Everything external is in the owner's name; nothing is hard-coded to a personal
account.

| Service | Used for | Where it is set |
| --- | --- | --- |
| GitHub | Code, CI, reminders schedule, Dependabot, CodeQL | Repository settings and Actions secrets |
| Vercel | Hosting, daily crons | Project → Environment Variables |
| MongoDB Atlas | Database, backups | Connection string in `MONGODB_URI` |
| Resend | Email | `RESEND_API_KEY`, verified domain |
| Sentry | Error tracking | DSNs, auth token |
| Google Cloud / Microsoft Entra | SSO apps (optional) | OAuth client ids and secrets |
| Google AI Studio | Gemini (optional) | `GOOGLE_GENERATIVE_AI_API_KEY` |
| Cloudinary, Pusher, Upstash, PostHog | Uploads, realtime, shared rate limits, analytics (optional) | Their keys |

Store `AUTH_SECRET`, `DATA_ENCRYPTION_KEY` and `VAPID_PRIVATE_KEY` in a password manager as well as in
Vercel: losing `DATA_ENCRYPTION_KEY` turns off everyone's two-step verification.
