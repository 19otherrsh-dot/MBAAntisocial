# MBAAntisocial

One app for college, whatever you study: book actual seniors, track every
deadline in one place, find the notes your own college wrote, and get tools made
for your field — instead of nine WhatsApp groups, a spreadsheet, and a Drive
folder nobody can search.

This repository implements the **Campus Edition** (PRD §15, Version B): the
campus-scoped product where the density actually lives.

> **Taking over the platform?** Start with [`HANDOFF.md`](HANDOFF.md): running it,
> shipping it, operating it, and what is left to do.

---

## Running it

Requires Node 20.9+ and a MongoDB instance. Setting up a new machine from
scratch: see [INSTALL.md](INSTALL.md).

```bash
npm install
cp .env.example .env.local     # then fill in MONGODB_URI and AUTH_SECRET
npm run db:migrate             # prepares the database
npm run seed                   # optional, but the app is hard to judge empty
npm run dev                    # the student app, http://localhost:3000
npm run dev:alumni             # the alumni app, http://localhost:3001
```

A local MongoDB via Docker:

```bash
docker run -d -p 27017:27017 --name mba-mongo mongo:7
```

On Windows, `setup.ps1` does all of the above and checks each step: tooling,
`.env.local` (created with a fresh secret if missing), MongoDB (starts a Docker
container when the URI is local), and `npm ci`. Add `-Seed` and/or `-Verify`:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup.ps1 -Seed -Verify
```

Generate a session secret with `npx auth secret`. `packages/core/src/env.ts` validates the
environment at boot and fails with a readable message rather than surfacing
`undefined` deep inside a request.

### Seed accounts

`npm run seed` builds one campus (IIM Ahmedabad) with four seniors publishing
slots, five juniors, a booked session, a completed session carrying both sides of
the feedback rubric, a resource library, four competitions, a feed with real
threads, tracked pipelines and interview intel, and data for every newer page —
opportunities, whispers, offer benchmarks, splits, a study room, contacts, and a
DM thread — plus a placement season twelve days out with a week of company visits.
Every account uses the password `seedpassword123`.

| Account | Role |
| --- | --- |
| `admin@iima.ac.in` | Institute admin — the admin console (sets up two-step verification on first visit) |
| `placements@iima.ac.in` | Institute staff — sees the campus report, moderates nothing |
| `ananya@iima.ac.in` | Senior, moderator — has the moderation queue |
| `priya@iima.ac.in` | Senior, mentor — has a completed session with feedback |
| `sneha@iima.ac.in` | Junior — has bookings, tasks, a pipeline, and an overdue item |
| `meera@iima.ac.in` | Junior — has a completed session and an open message thread |
| `kabir@iima.ac.in` | Alum nobody has confirmed — cannot post referrals until an admin does |
| `alumni@iima.ac.in` | Alumni app: the alumni office (sets up two-step verification on first visit) |
| `nandini@example.com` | Alumni app: a member, batch of 2015 |
| `devansh@iima.ac.in` | Junior — three weeks into a mentoring programme with Nandini |
| `rohan@iimb.ac.in` | Junior at IIM Bangalore — another campus, which must see none of the above |

A second college, Demo University, has a junior and a senior in every field, with the same password:
`nikhil@demo.example` and `farah@demo.example` (engineering), `aisha` and `karthik` (medicine), `rhea` and
`imran` (law), `sanya` and `varun` (management), `joel` and `divya` (commerce), `tenzin` and `maya` (another
field). `npm run demo` turns it into a whole college with staff, reports and alumni, for showing to others.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `npm run dev:alumni` | Development server for the student app / the alumni app |
| `npm run build` / `npm start` | Production build and serve; `build:alumni` / `start:alumni` for the other app |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint, including the React Compiler rules |
| `npm run seed` | Rebuild the seeded campus (reads `.env.local`) |
| `npm test` | Unit tests; add `TEST_MONGODB_URI` to run the database tests too |
| `npm run db:migrate` | Apply pending data migrations (`migrations/`); `db:migrate:status` lists them |
| `npm run db:migrate:create -- <name>` | Start a new migration |
| `npm run db:rehearse` | Try pending migrations on a copy of the database, and check nothing is lost |
| `npm run platform:grant -- <email>` | Make someone a platform operator (`platform:revoke` undoes it) |
| `npm run worker` | Work through background jobs continuously (optional; the scheduled call does the same in bursts) |
| `npm run worker:alumni` | The same for the alumni app: imports and bulk email |
| `npm run db:indexes` | Build every declared index (run once per production deploy) |
| `npm run test:e2e` / `test:e2e:alumni` | Playwright, desktop and phone, against a production build (reseeds the database) |
| `npm run test:e2e:both` | The same with both apps running, for what happens between them. Build both first |
| `npm run test:import -- <url>` | Import 50,000 rows while members use the alumni app (freshly seeded database) |
| [`STAGING.md`](STAGING.md) | Step by step: a private copy on the internet |
| `npm run demo` | Builds Demo University, a whole college to show to others, or puts it back as it was: [`DEMO.md`](DEMO.md) |
| `npm run seed:volume` | Adds a made-up college of 20,000 alumni to load-test against; `-- --remove` takes it away |
| `npm run load-test` | Signed-in load test of the busiest reads; fails over a p99 budget. `LOAD_APP=alumni` for the other app |
| `npm run db:check-restore` | Checks a restored backup against the live database, reading only |
| `npm run verify` | typecheck → lint → test → build |

---

## Architecture

Next.js 16 (App Router, Turbopack) · React 19 · MongoDB via Mongoose 9 ·
Auth.js v5 · zod · CSS Modules.

```
apps/
  student/           The student app
    src/app/         Pages and API routes
    src/components/  Its own interface: shell, game, security, season
    src/lib/         Its own rules: gamification, scheduling, company pages, jobs
    tests/  e2e/     Unit, integration and browser tests
  alumni/            The alumni app: importing a list, joining, directory, news,
                     events, memberships and the alumni office's tools, laid out the same way
packages/
  core/              What both apps share: sign-in, permissions, colleges,
                     memberships, invitations, limits, jobs, audit, models,
                     and help between students and alumni: sessions, mentoring,
                     referrals, calendars; events, payments, memberships,
                     uploads
  ui/                Shared interface: design tokens, primitives, sign-in pages,
                     session cards, mentoring programmes
e2e/                 Browser tests with both apps running
migrations/          Data migrations
scripts/             Seed, indexes, rehearsal, platform access, load test
```

Dependencies point one way: apps use packages, packages never import an app, and
lint fails if one does.

### Colleges and people

A college is a record (`Institute`), created on the Platform page. Its `key` is
the name stored on all of its data and never changes; its display name can. A
person has one account and a *membership* at each college, with a role, batch and
standing of their own there. Four rules keep that safe:

- `resolveActor()` picks the membership a request acts as. A cookie remembers the
  choice, and only ever selects among the person's own memberships.
- `membersOf(campus)` is the only way to list a college's people.
- `seenFrom(campus, record)` shows someone as that college knows them, and drops
  the list of where else they belong.
- `changeMembership()` and `joinCollege()` are the only writers.

The older `campus`, `role`, `batch` and `year` fields on `User` are kept as a copy
of the home membership, so the previous release still works on a migrated database.

### Fields of study

Everyone belongs to a *portal*: engineering, medicine, law, management, commerce with arts and science, or a
general one. `packages/core/src/portals/` has one file for each, holding everything that differs: what things
are called, courses and departments, career paths, interview rounds, kinds of practice, contests, exams, how
the AI speaks and what it must not do, and a colour. Screens ask `usePortal()` for words and lists and never
name a field themselves, so a new one is a new file and a line in `portals.ts`.

`place()` works out the rest from a course and a year: how long it takes, the batch, and whether someone is
*senior*, which is what lets them host. Nothing else in the code compares years. A job moves everyone up each
July.

### The feed

An author picks who reads a post: their field at their college, their college, or everyone. `feedFor()` is the
one place that turns this into a query, and answering, reacting and reporting ask it too. Whether "everyone"
crosses colleges is a setting (`packages/core/src/feed/reach.ts`): on for all at first, since an empty feed is no
use, and switched off for one college or all of them as they fill up. The switch changes what is read and never
what was written, so nothing becomes more public than its author chose.

### The route wrapper

Every API route goes through `route()` in `packages/core/src/api/handler.ts`, which
resolves the session, validates the body and query against a zod schema, applies
rate limiting, connects to the database, loads the caller, gates on role, and
serialises any thrown `ApiError` into a consistent JSON envelope. Handlers below
that line can assume a valid `actor` and parsed input.

**The caller is read from the database on every request, not from the token.**
The session token proves *who* is calling; what they may do — role, campus,
suspension — is looked up fresh by primary key. A token is a thirty-day
snapshot, and authorising from it meant a suspended account kept working and a
revoked moderator stayed a moderator until it expired. A password reset also
retires every session issued before it.

Input is validated **before** the database is touched, so a malformed request
costs a schema parse rather than a connection from the pool.

### Client data layer

`useApiQuery` aborts in-flight requests when the query key changes, so a slow
response for a filter the user has already moved past cannot land and overwrite
the current one. `loading` is derived by comparing the settled result's key
against the current one rather than flipped by a `setState` inside an effect.

Live counters (points, karma, streak) come from `/api/me`, never the session
token — a JWT is only reissued at sign-in, so anything stored on it would be
frozen at whatever it was that day.

---

### Time

Every "which day is it" question — streaks, habit due dates, "due today",
notification copy — is answered in `APP_TIME_ZONE` through `packages/core/src/time.ts`,
never the host's clock. Hosts run in UTC, where an Indian campus's day rolls
over at half past five in the morning.

### Realtime

Messages and notifications go out over Pusher on **private** channels
(`private-user-<id>`, `private-room-<id>`), each signed by `/api/pusher/auth`
after checking the caller may read it. Realtime is optional: without keys, an open
chat asks for news every few seconds and the bell every minute (`useNews` in
`packages/ui/src/client/useNews.ts`).

### AI

`apps/student/src/lib/ai.ts` wraps the model calls. Replies stream to the browser as plain
text, and a model failure before the first word becomes a real error status
instead of an empty reply. The interviewer is grounded in the campus's own
Interview intel for the company being practised, and finishes with a scorecard
on the same rubric seniors use. The resume roast reads the PDF in memory and
keeps nothing.

**What it costs is bounded.** Every model call goes through `aiMeter.run()`
(`packages/core/src/ai-usage/`), which takes one request from each `AiQuota` before the
model is called: a daily one per person and a monthly one per campus. The take
is a single conditional update, so parallel requests cannot slip past, and it
is handed back if the call fails. Over the limit, the model is never called and
the person is told when the allowance returns. Admins see the month's use, by
feature and without names, under AI usage.

### The game layer

`apps/student/src/lib/game/` holds the rules as pure functions — levels, daily quests,
achievements, the season path — and `loadGameState()` assembles them from the
points ledger. Nothing is a second source of truth: a quest's progress *is*
today's ledger rows, an achievement *is* a lifetime count. Claims
(`POST /api/game`) are re-checked on the server and paid through a stable
ledger entity, so a retry, a double-tap, or a second tab pays once.

On the client, the API wrapper announces every change (`api:mutated`); the
`GameProvider` re-reads progress and turns the difference into feedback — a
floating "+XP", a quest toast, or a full-screen celebration. Pages never call
the game directly. Celebrations already seen are recorded on the account, and an
account's existing standing is recorded as seen on its first load, so nobody is
greeted by fireworks for last month.

What stays from the original design: ranking is opt-in (the weekly league
included), streaks forgive a missed day, and streak shields are earned by
showing up — never bought. All motion respects `prefers-reduced-motion`, and
sound effects are synthesised (no files) and switchable from the Quests page.


`apps/student/tests/unit` covers the rules that are easy to get subtly wrong — time zones,
streaks, banding, channel names, name normalisation, Markdown escaping, and the
session-update escalation. `apps/student/tests/integration` runs against a throwaway MongoDB
(`TEST_MONGODB_URI`): one-payout ledger awards, daily caps, milestone payouts,
mentor capacity, atomic split claims, the campus boundary on messaging,
once-only reminders, admin rules, the append-only audit log, two-step
verification, session revocation, and engagement counts. `e2e/` drives a real
browser through sign-up and onboarding, the game loop, two-step setup and the
admin console, signing out everywhere, permission boundaries, the phone layout,
and the campus boundary: it signs in as another campus and checks every read
endpoint for this campus's people, and that its records cannot be reached by
id. CI also audits production dependencies; Dependabot and CodeQL watch the
rest. CI
(`.github/workflows/ci.yml`) runs all of it against a MongoDB service.

## Placements

**Company pages** (`/companies/<key>`) gather what the campus knows about one
employer: questions, offers, mock hosts, visits, open opportunities, and — for
the viewer only — their own process and contacts. Each section is a
`CompanySource` in `apps/student/src/lib/companies/sources.ts`; a new kind of information is
a new entry. They meet on `companyKeyOf()` (`packages/core/src/company.ts`), which reads
"Bain", "Bain & Company" and "BAIN & CO." as one employer. Changing its rules
needs a migration to re-key stored rows.

**Season mode** (`/season`). The placement office sets the dates and adds
company visits; students get a countdown, their shortlists, the week's visits,
and a plan of at most four things for today. Each suggestion is a pure
`PlanRule` (`apps/student/src/lib/season/plan.ts`), ordered by priority. Reminders about a
visit go only to people tracking that company.

**Referrals** can be posted only by alumni an admin has confirmed
(`packages/core/src/alumni.ts`). Ticking "alumni" at sign-up is a claim, not proof.

## Getting ready

**One CV, many versions.** `Cv` holds everything once; a version is a list of what it leaves out. A
corrected date is corrected everywhere. The PDF is printed on our server from the college's format, so
a whole batch's CVs look alike, and it is real text that screening software can read. The checker and
the job comparison are plain rules: they cost nothing and send nothing anywhere.

**A practice runs itself.** `statusOf()` works out from the clock whether a group is waiting, thinking,
talking or marking, so nothing has to run in the background for it to move on. Marking the others is
the price of reading your own.

**Figures that name nobody.** `protect()` merges groups under five, says small numbers in words, and
holds back a second figure when the first could be found by subtraction.

## The alumni app

**A record is not an account.** The college's list lives in `AlumniRecord`; a person who
joins gets an `AlumniProfile` linked to their record. Staff correct records, people own
their profiles, and leaving deletes the profile and cuts the link.

**Importing** happens in steps that can each stop and resume: the browser reads the file,
sends rows a thousand at a time, a background job checks them against the list, staff look at
a preview, and a second job applies it. Every change is kept, so an import can be undone.

**Joining** rests on one distinction (`packages/core/src/alumni/matching.ts`): *proof* is
reading mail at the address the college has; *likely* is details that agree, which anyone who
knows the person could type. Only proof lets someone in without a human.

**Hidden means hidden.** Reads go through `redact()` and searches through
`readableWhere()`, so a hidden phone number can neither be read nor guessed at by searching.

**Bulk email** picks people by *kind*, and the kind carries its own rule about who may be
written to, so nobody can send news to people who never agreed to it.

## Events, payments and memberships

**What a browser says about money is never believed.** Not the payment form, nor even a signed
report from Razorpay, which only makes us go and ask Razorpay what was paid. Whatever starts it,
`settle()` does the same work, each step of it safe to repeat, so ten reports of one payment make
one ticket and one receipt.

**A place is taken before it is paid for.** Booking takes the places with one conditional update
and holds them for 20 minutes. If the money arrives after they have gone, it is sent back.

**The money is the college's.** Payments go into its own Razorpay account. This app holds the keys,
sealed, and never the money.

**Receipts are never edited.** A refund adds a credit note. They stay when the payer leaves, with
nothing pointing to an account.

**A gift says what the law asks and no more.** Citizenship is a question, because the law sends foreign
gifts to a separate account and nothing else can tell. A tax number is asked for only by someone who wants
the certificate, sealed at once, and shown by its last four characters from then on.

**A promise is worked out, not kept.** How far along a pledge is comes from counting its gifts, so nothing
drifts when a gift is refunded or a report arrives twice. When a bank collects by itself, each charge
becomes a payment like any other, and the same code gives it a receipt.

**The platform is one more payee.** Colleges pay it through the code that pays them, under a name no
college can have. That is one set of rules for refunds, tax and numbering, and one place for a mistake.

**Not paying never locks anyone out.** A college whose plan has ended keeps everything and can add nothing.
`standingOf()` decides, from dates alone.

**The door works from the phone.** The list is taken along as hashes of the tickets, so a lost
phone is not a pile of blank ones. What is noted is stored on the phone first and sent when there
is a signal; two doors that were both offline are merged person by person, the latest word winning.

**A lead is not a small admin.** `runBy()` is the start of every query about running events, and for
a chapter lead it contains only their chapters. Leads run free events only.

**Files skip our server.** The browser is given permission to send one file to one place, and we look
at what arrived before anything uses it. Whatever nobody used is deleted after a day.

**Coming back is three dates.** A profile keeps the first, second and latest day someone came, and
nothing about what they did. That is enough to say how many return, which is the question that
matters. Insights shows counts, and says "too early" rather than 0% when there is nobody to count yet.

## Help between students and alumni

**An offer is not a profile.** An alumni profile says which *alumni* may see what. Students
are not alumni, so they see `MentorOffer`, which the alum writes for them, and nothing else.

**A limit that holds.** A mentor sets how many requests they take in a month. The place is
taken with one conditional update before anything is booked, so many students pressing at
once cannot get past it. A student who cancels gives the place back; a mentor who declines
does not, since reading a request also takes their time.

**No double booking.** A booked session records the quarter hours it holds, and a unique index
on mentor and quarter hour lets only one session have each. Office hours are kept on the
mentor's own clock, so they do not move when summer time does.

**Calendars are a copy, never the source.** Each change queues a job that makes both calendars
match the session, however many times it runs. If Google is slow or refuses, the booking
stands. We ask only for permission to see *when* someone is busy and to manage entries in
calendars they own.

**A CV is lent.** An alum can open it only while that request is open. It is always sent as a
download, never shown on our own address.

## Running an institute

The pieces an institute's IT and placement office need, each behind one seam.

**Platform console** (`/platform`, operators only, two-step verification
required). Create, edit, pause and resume colleges; invite a college's first
admin; see what each uses against its limits; retry background work that gave
up. Operators are named with `npm run platform:grant`, never from a screen.

**Invitations.** An admin invites an address to a role. The link works once, for
14 days. Someone with an account joins with it; someone new creates one.

**Branding.** A college sets a logo and one colour (`/admin` → College).
`shadesOf()` derives the shades the interface needs and adjusts them until text
is readable (WCAG AA) in light and dark. The look follows the college being
viewed, and on a college's own web address it shows before sign-in.

**Limits.** `packages/core/src/plans/registry.ts` lists what is counted (members,
AI requests, bulk emails, uploads) and what each plan allows. There are no prices
and nobody is charged.

**Background jobs.** `enqueue()` writes a job down; `drain()` works through it in
slices, from a scheduled call or `npm run worker`. A handler saves a cursor as it
goes, so a server that stops part way costs only time. A new kind of job is one
`JobHandler`.

**Single sign-on.** Google and Microsoft Entra ID through Auth.js, alongside
email and password. A provider appears on the sign-in page only when its keys
are set (`packages/core/src/sso.ts` is the registry; adding Okta or SAML via an OIDC
bridge is one entry). Sign-in is decided by one pure function,
`decideSsoSignIn`: the provider must vouch for the email, and its domain must
belong to a college (set on the Platform page, or in `CAMPUS_EMAIL_DOMAINS`) — so SSO can never place someone
in a campus their address does not prove. A matching account is linked; a new
one is created as a first-year and asked their year in onboarding.

**Admin console** (`/admin`, role `admin`). People — search, filter, change a
role, suspend or restore, sign someone out everywhere, reset a lost
authenticator, each with a reason; Engagement — members, weekly active people,
how many come back, and which features they use (aggregates only, from the
activity ledger); Competitions — add, edit, archive the campus calendar; Audit
log — every privileged action, filterable and exportable as CSV. Rules live in `packages/core/src/admin/*` (no changing your own
role, never removing the last admin, everything campus-scoped), and the API
routes stay thin.

**Two-step verification.** TOTP with any authenticator app, plus ten
single-use recovery codes (`packages/core/src/security/two-factor.ts`). Optional for
everyone; required for admins and moderators, whose routes also need a recent
*step-up* — a code entered in this session within 12 hours. The step-up is a
server-side grant bound to the session's id (`StepUp`), so nothing the browser
sends can mark a session verified. Secrets are AES-256-GCM encrypted at rest
(`secret-box.ts`), recovery codes stored as hashes, and each code works once.

**Sessions.** "Sign out everywhere" (Profile → Security, or an admin for
someone else) refuses every token issued before that moment; so do password
changes and suspension. The browser returns to sign-in on its next request.
The session cookie only renews on full page loads, so a sign-out cannot be
undone by a prefetch still in flight.

**Audit log.** `AuditLog` is append-only: the model refuses updates, and
`recordAudit()` never throws, so a logging hiccup cannot fail the action it
records. Role changes, suspensions, report resolutions, hidden content,
password resets, SSO provisioning, competition edits, and account deletions are
recorded with who, what, when, and why.

**Notifications.** `notify()` writes the in-app item, then hands it to every
channel that accepts it (`packages/core/src/notify/channels.ts`): realtime via Pusher,
and email via Resend for the kinds that matter — bookings, cancellations,
reschedules, reminders, deadlines, moderation. Each person can turn email off
in Profile. A new channel implements one interface.

**Web push.** With VAPID keys set, Profile offers "Notify me on this device".
Messages are encrypted for that browser, sent through its maker's push service
(only those hosts are accepted, so the server cannot be pointed elsewhere), and
shown by `public/sw.js`. A device follows whoever is signed in on it, and is
dropped on sign-out, "sign out everywhere", a password reset, or when the push
service says it is gone. On iPhone, push works only once the site has been
added to the Home Screen.

**Product analytics.** Off unless `POSTHOG_KEY` is set. Events are a closed,
typed list (`packages/core/src/analytics/events.ts`) sent from our server under a keyed
pseudonym, never from the browser: no names, emails, companies, or typed text,
and anyone can opt out in Profile. `AnalyticsSink` is the one interface to
implement for another provider.

**Calendar invites.** Bookings email an `.ics` invite (RFC 5545, a stable UID
per session) to both sides; a reschedule updates the same event and a cancel
removes it, in Google, Outlook and Apple Calendar alike.

**Reminders.** `apps/student/src/lib/jobs/reminders.ts` is a list of rules — a session in
24 hours and in 1 hour, a task due soon, a saved competition's deadline, an
interview round tomorrow, a tracked company's visit. Each send is claimed in `ReminderLog` first, so a
reminder goes out once however often the job runs. `/api/cron/reminders` runs
them; `.github/workflows/reminders.yml` calls it hourly (Vercel's free plan
runs crons only daily, which `vercel.json` keeps as a fallback).

**Error tracking.** Every server error is logged as one JSON line
(`apps/student/src/instrumentation.ts`) and, with `SENTRY_DSN` set, sent to Sentry —
browser errors too with `NEXT_PUBLIC_SENTRY_DSN`. Nothing personal is sent: no
cookies, bodies, query strings, or user details. Application code reports
through `reportError()` only, so the vendor is swappable.

**Migrations.** Data changes ship as `migrate-mongo` scripts in `migrations/`,
recorded in a `changelog` collection so each runs once. Index changes stay
declared on the models and are built by `npm run db:indexes`.

## Deploying

**Vercel (recommended).** Import the repository, set **Root Directory** to
`apps/student`, set the environment variables from `.env.example`, and deploy. The
alumni app is a second project from the same repository with the root
`apps/alumni`, the same `MONGODB_URI`, `AUTH_SECRET` and `DATA_ENCRYPTION_KEY`, and
its own `APP_URL`; see `HANDOFF.md` §4 for the rest. `vercel.json` schedules the weekly digest and
a daily reminder run. Use MongoDB Atlas for the database. On each deploy that
changes the schema, run against the production database:

```bash
npm run db:migrate && npm run db:indexes
```

For hourly reminders, add `APP_URL` and `CRON_SECRET` as GitHub Actions secrets.

**Anywhere with Docker.**

```bash
cp .env.example .env.production   # set AUTH_SECRET, APP_URL, and the integrations you use
docker compose up -d --build      # the student app plus MongoDB with a persistent volume
docker compose --profile alumni up -d --build   # the alumni app too
```

The image is a standalone Next.js server running as a non-root user, with a
health check on `/api/health`. Pass `--build-arg APP_URL=https://…` so the
HTTPS-only headers (HSTS, upgrade-insecure-requests) are emitted.

**Before launch**

- [ ] `AUTH_SECRET` is fresh and long; `APP_URL` is the real `https://` origin
- [ ] Each college has its email domain set on the Platform page
- [ ] `RESEND_API_KEY` and `EMAIL_FROM` set (turns on email confirmation)
- [ ] `UPSTASH_REDIS_REST_URL` / `_TOKEN` set, if every rate limit should hold across servers (optional)
- [ ] `GOOGLE_GENERATIVE_AI_API_KEY` set and `GEMINI_MODEL` pinned to a stable id
- [ ] Pusher keys set for realtime (optional)
- [ ] `npm run db:migrate && npm run db:indexes` run against the production database
- [ ] `DATA_ENCRYPTION_KEY` set (separate from `AUTH_SECRET`)
- [ ] An operator exists (`npm run platform:grant -- <email>`) and has invited each college's first admin
- [ ] SSO keys set if the institute signs in with Google or Microsoft (redirect URIs in `.env.example`)
- [ ] `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` set, and alerts routed to someone
- [ ] `CRON_SECRET` set, plus the `APP_URL` / `CRON_SECRET` GitHub secrets for hourly reminders
- [ ] `/api/health` wired to your uptime monitor
- [ ] `/legal/terms` and `/legal/privacy` reviewed by counsel for your jurisdiction

**What is in place:** a strict Content Security Policy and the usual security
headers, HSTS over HTTPS, an error hook (`apps/student/src/instrumentation.ts`) that logs one
JSON line per server error for any log drain, a global error screen, robots and
sitemap, password reset and email confirmation, account export and deletion
(Profile → Your data), and CI that runs everything on each push.

## Performance

Measured on a production build with seeded data. Cold loads, signed in where
the page needs it; the phone profile is a Pixel 7 with a 4× slower CPU on slow
4G (150 ms round trips, 1.6 Mbps).

| | Desktop | Phone |
| --- | --- | --- |
| First paint | 0.07–0.12 s | 0.74–0.80 s |
| Largest paint, signed-in pages | 0.24–0.28 s | 2.4–2.5 s |
| Layout shift (CLS) | ≤ 0.02 | ≤ 0.07 |
| Today → Path navigation | 0.14 s | 0.44 s |
| Tick a task → "+XP" on screen | 0.27 s | 0.93 s |
| Celebration animation | 61 fps | 61 fps |

Lighthouse: accessibility and best practices 100 on every page measured;
performance 92–100 except Path on the phone profile (75, a simulated estimate —
the real measurement above is 2.5 s). Signed-in pages score lower on SEO only
because `robots.txt` keeps them out of search on purpose.

**Under load** (`npm run load-test`: 25 concurrent signed-in clients against
one local Node process and MongoDB): 220–350 requests/s on the account, game,
feed, tasks, notifications and standings APIs with p99 at 90–180 ms, 96 pages/s
for the signed-in home page at p99 520 ms, no errors. Throughput scales with
instances; with more than one, set the Upstash keys so rate limits are shared.

Two choices carry most of it: the account and game state are preloaded in the
first flush of the HTML, so they load in parallel with the JavaScript; and
placeholders are sized to the content they stand in for, so nothing jumps.

## Design decisions worth knowing

**The pipeline and the intel bank are one loop, not two features.** A tracked
round writes a real deadline into the task list and surfaces the matching mock
session type; concluding that round opens the debrief prompt, and what the
student writes down lands in the campus question bank. Both halves of what the
product needs — a reason to open it, and a contribution to the shared asset —
fall out of the student doing the thing they were going to do anyway.

This is also the only part of the product that compounds without further work.
A question logged this December still prepares juniors two seasons from now, and
a national marketplace cannot replicate it: its users are spread across every
institute, so its density for any one company at any one campus is effectively
zero. Campus scoping is what makes "what the panel asked *here*" a thing that
can exist.

**Messaging is not a general capability.** The scheduling module exists because
unstructured DMs to seniors *are* the problem it replaces. An open inbox
reintroduces exactly that and bypasses the booking cap, since a DM respects no
cap. So `lib/connections.ts` unlocks a conversation only once something has
happened between two people: they completed a session together, the other person
messaged first, one of them posted an opportunity inviting contact, or a
moderator is involved. Everything else is a cold DM. The gate applies to reading
a thread as well as writing to one — otherwise it only stops people sending, not
looking.

**Campus is proven, not claimed.** Everything is scoped by campus, so a
dropdown is not a boundary. `CAMPUS_EMAIL_DOMAINS` binds a domain to a campus;
once bound, the address decides the campus and must be confirmed before the
account can sign in. No role — alumni included — bypasses the campus scope.

**Cross-campus is the author's choice, per item.** A feed post or study room
reaches other campuses only when the person creating it says so. The
all-campuses view shows those items and nothing else.

**Opportunities are campus-internal, not a job board.** Competing on external
listings means competing with national marketplaces without their employer
relationships, and an empty listings page is the single most damaging screen a
small platform can show. What is here is supply that already exists on a campus
and appears on no placement portal — club recruitment, TA positions, live
projects, student ventures — plus alumni referrals, which are a person from your
own school rather than a listing anyone can scrape.

**The campus report is aggregate-only, with a disclosure floor.** `/campus`
answers the question a placement cell has that no incumbent system can — *is
this batch prepared* — from leading indicators rather than outcomes. Because
individual pipelines are private, any breakdown covering fewer than
`MIN_REPORTABLE_COHORT` students is **withheld entirely** rather than rounded:
on a small campus, "one applicant to Company X, rejected" identifies that person
as surely as a list would. Track demand counts distinct students, not
applications, so one person chasing eight consulting firms cannot inflate a cell
past the floor.

**Staff access is a separate grant from moderation.** `placement_office` reads
the report and moderates nothing; `moderator` hides content and sees no report.
A placement officer has no business hiding a student's post, and a student
moderator should not become institute staff by implication.

**A pipeline is private by construction.** There is no campus-wide read path for
applications and no index that would support one — who applied where, and who
was rejected, is the most sensitive data in the product. Only the question bank
is shared, and only through a deliberate, per-round act of contribution.
Deleting an application leaves contributed questions in place: they were given
to the campus, not attached to one person's record-keeping.

**Anonymity has exactly one narrow exception.** A contributed question can hide
its byline, defaulted on for rounds the contributor did not clear. Requiring a
name on a rejection would simply stop the most useful entries being written. The
contributor id is still stored, so moderation and karma both still work — this
hides a name, it does not create an unaccountable posting channel.

**Points and karma are separate ledgers.** Points measure looking after
yourself; karma measures looking after everyone else. Only karma is worth
ranking, which is what stops a leaderboard rewarding pure self-interest. Both
are append-only rows in `LedgerEntry`, with daily caps and a unique
`(user, action, entity)` index — so an award cannot be farmed by repeating an
action, and a retry or double-click cannot pay out twice.

**Session credit lands on completion, not booking.** Crediting at booking time
makes book → cancel → re-book an unbounded points loop and rewards intent rather
than attendance.

**Feedback direction is derived server-side.** Which rubric applies is decided
by the caller's relationship to the specific slot. The client cannot assert it,
and the session must actually have completed.

**Everything is campus-scoped in the query.** Not filtered in the UI — a student
at one school cannot see or book slots published at another, and a slot id from
another campus reports as "not found" rather than "forbidden" so ids cannot be
probed for existence.

**Demand is capped at the requester.** A junior may hold three live bookings,
and mentors set a weekly capacity on top. Capping demand at the source is what
lets seniors keep availability open (PRD §11); the alternative is seniors
quietly withdrawing.

**Streaks forgive a missed day.** PRD §16 rules out guilt-based mechanics, and a
streak that shatters the first time someone has a bad week punishes exactly the
users under the most pressure. Milestones pay out; nothing nags.

**Leaderboards are opt-in, enforced in the query.** Someone who never opted in
is not merely hidden from the board — they are not in the result set.

**The feed is chronological.** No engagement ranking, no infinite scroll. This
feed does not need an algorithm to be worth reading, and a second
highlight reel would reproduce the comparison dynamic the product is meant to
avoid.

**Resource sharing is scoped away from gradable work.** `RESOURCE_KINDS` has no
value representing a current submission, so the guardrail is the absence of a
code path rather than a policy page nobody reads. Uploads are additionally gated
on recorded acceptance of the sharing policy.

**Offer intel publishes bands, never figures.** Reports carry no author, and
every individual figure — including a track's top offer — is published as a
band. Each account can file at most six reports, counted on the account rather
than the report, so one person cannot set a benchmark.

**The fun is cooperative.** The one shared number on Today is a season goal the
whole batch pushes together; it ranks nobody. "Your impact" turns karma back
into what it stands for — people helped. An offer gets a moment of its own, and
a nudge to leave something behind for next year.

**People own their data.** Profile → Your data downloads everything stored
about the account as JSON, and deletes the account behind a password and a
typed confirmation. Interview questions survive deletion without the name —
they were given to the campus.

**Moderation shipped in version one.** Reporting, a moderator queue, and
hide-don't-delete exist now — before the pressure to loosen anything arrives.
Hidden content stays reviewable, including when the call was wrong.

---

## What is deliberately not built

- **Calendar-API meeting links.** §6.1 calls for auto-generated Meet/Zoom links
  via calendar integration, which needs per-institute OAuth. Mentors supply a
  standing room link; a booking without one flags that a link is still needed
  rather than silently booking a session nobody can join.
- **SAML and SCIM.** SSO is OIDC (Google, Microsoft). An institute on SAML-only
  identity needs an OIDC bridge, and accounts are provisioned on first sign-in
  rather than pushed by a directory.
- **Anonymous feed posting.** Anonymity exists only where it is narrow and
  moderated: hidden bylines on interview questions, course reviews, and offer
  reports. Each stores enough for a moderator to act.

### Known limitation

The limits that stop guessing, unwanted email and AI bills are counted in the
database, across every server (`packages/core/src/api/rate-limit.ts`). The rest, which
only slow down one busy person, are counted by each server on its own unless
`UPSTASH_REDIS_REST_URL` and `_TOKEN` are set.

---

## Verification

`npm run verify` runs typecheck, lint, tests, and a production build. The lint config
includes the React Compiler rules, which are treated as errors rather than
suppressed — no `Date.now()` during render, no synchronous `setState` inside an
effect.
