# MBAAntisocial — Handoff

**As of:** 29 December 2026 · **Version:** 0.24.0 · **Branch:** `claude/charming-allen-6rl3or`

This is the document to read first if you are taking over the platform: what it is,
how to run and ship it, how it is built, how to operate it, and what is left to do.
The README goes deeper on design decisions; `INSTALL.md` is a click-by-click setup
for a fresh Windows machine.

---

## 1. What it is

Two apps on one set of accounts: a student app for any college and any field, with tools made
for what each person studies, and an alumni network that a college fills from its own records.

**A portal for each field.** Someone picks their field when they sign up: engineering and computing;
medicine and health; law; management; commerce, arts and science; or another field. That decides what
things are called, which career paths, rounds, exams, contests and practice they are offered, how the AI
speaks to them, and the colour of the app where the college has none of its own. A junior engineer sees
hackathons and whiteboard rounds, and a law student sees moots and chambers. `/for/engineering` and the
others are public pages, one for each.

**One feed.** Everything else is shared by the whole college, and the feed can be wider still. An author
chooses who reads each post: their field at their college, their college, or everyone. While
`/platform` → **One feed for every college** is on, everyone means every college. Turn it off and each
college has its own. One college can also be set differently from the rest. No old post is ever shown to
more people than its author chose.

A college can have every field or only some, picked under **Platform → Edit → Fields of study**. Where there is
one, new students are not asked for it. Apart from that, each college is closed: students sign in with their institute email and see only their
own campus. The alumni app is the same for every field. The main areas:

| Area | What people do there |
| --- | --- |
| **Placements** | Season mode: countdown, company visits, and a short plan for today; a page per company with everything the campus knows about it; track applications and interview rounds (Pipeline); share and read interview questions by company (Interview intel); compare anonymous offers (Offer intel); keep a contact book (Black book); browse opportunities |
| **Alumni help** | Find a mentor by role, company and city; book a 15-minute chat or ask for a programme with goals and check-ins; ask for a referral with a CV and follow it to the result. Needs the college's alumni app switched on |
| **Prep** | Write a CV once and make a version for each kind of job, checked, compared with a job description, and printed in the college's format; practise with classmates against a clock, and mark each other: discussions, business cases, whiteboard problems, clinical cases, moots or debates, by field; revise flashcards that come back just before they are forgotten; book seniors for mocks, vivas, moots and exam advice, who publish slots and give rubric feedback; practise with an AI interviewer; get a resume roasted by AI; tasks with recurring habits; competitions |
| **Campus** | Feed and Q&A, direct messages (opened by a completed session, an opportunity that asks for them, or a full cost split), study rooms, a resource library, by field or for all, anonymous whispers, a syndicate for splitting costs, standings |
| **Institute** | Campus report for the placement office, with how ready the batch is as group figures only; the college's CV format; moderation queue; the admin console |
| **Lessons** | The home page is a path of units, seven for each field: three short lessons and a review in each. Six questions to a lesson, marked at once, with the reason. Stars for getting them right, and what went wrong comes back under Mistakes. A college’s staff write lessons of their own under **Lessons**, which come first, and see what a batch finds hard |
| **Game layer** | XP, levels, a daily goal, three daily quests (one is always a lesson) and a chest, streaks with shields, achievements, milestones, a weekly league with rungs to climb, a reminder for those who ask, and celebrations — modelled on the habit loops of language-learning apps, with an original mascot and art |

In the alumni app:

| Area | What people do there |
| --- | --- |
| **Joining** | Follow a personal link from the college, or scan its QR code and ask. An address on the college's list gets in by itself; otherwise batchmates vouch, or staff decide |
| **News** | Posts to the whole college, a batch or a chapter; likes, replies, reports |
| **Directory** | Find people by name, batch, city, employer, skill, or what they will help with. Each person decides who sees their email, phone and employer |
| **Events** | Book for yourself and guests, pay, wait for a place, cancel; a ticket that opens without a signal; photos afterwards |
| **Membership** | Join for a year or for life; a card with a code that anyone can check |
| **Give** | Give to an appeal once, regularly, or promise it for later; be named or not; get a receipt at once. Batches see how they compare |
| **Chapters** | Join by city, industry or interest. A lead describes the chapter and runs free events for it, and sees nothing else |
| **Help** | Say what you offer students, when, and how many requests a month; hold sessions; run programmes; post referral openings and choose who to put forward; connect a calendar |
| **You** | Profile, privacy, the record of what they agreed to, a copy of their data, leaving |
| **Alumni office** | Upload the alumni list (Excel or CSV); approve requests; records and saved groups; email many people; events and the door; memberships; giving: appeals, gifts by cheque, promises, and the yearly tax statement; payments, refunds and a check against Razorpay; chapters and their leads; reported posts; activity log. **Insights**: who joined and came back, help given, events, how good the list is, as counts to download. A getting-started list that ticks itself, and a guide |

Roles: `student` (a junior), `mentor` (shown as Senior, far enough along to host), `alumni`,
`moderator`, `placement_office`, `alumni_office` (runs the alumni app; admins can too), `admin`. A role belongs to a membership, so one person
can be an alum at one college and an admin at another. Separately, an **operator** runs
the platform across colleges, and can hold a college's trial to agreed goals (`/platform` → **Pilot**).
Operators also set what colleges pay, under `/platform` → **Billing**; a college's admin chooses and pays for its plan
in the student app (Admin → **Plan**) or the alumni app (Office → **Your plan**).

## 2. State at handoff

**Works and is tested:** everything listed above, on desktop and phone, in light and
dark mode, installable as an app (PWA).

| Check | Result |
| --- | --- |
| Typecheck, lint (with React Compiler rules) | Clean |
| Unit and integration tests | 259 student, 140 alumni, passing |
| End-to-end tests (Playwright, desktop + Pixel 7) | 85 student, 111 alumni, 8 with both apps running, passing. A few run at one size only |
| Migration rehearsal | Passes on seeded data, including someone at two colleges. **Not yet run on real data** |
| 50,000-row alumni list, one local server | Uploaded in 5 s, checked in 17 s, imported in 19 s, undone in 7 s. Four members using the app meanwhile: 95% of their requests under 0.22 s, none failed |
| Production dependency audit | 0 known vulnerabilities |
| Load test, 25 people at once at a college of 20,000 alumni, one local server | Both apps inside 800 ms for 99% of requests, 0 errors. Home pages: about 60 a second each. Mentor search 60, alumni directory and its search 100. Alumni office pages, 3 staff at once: 0.35 s or less. **Not yet run on the live setup** |
| Restore drill, on a local database | A real dump, restored and compared: passes. Missing records, lost indexes, broken links and unreadable secrets were each caught. **Not yet done with an Atlas backup** |
| Lighthouse (version 0.3.0) | Accessibility and best practices 100; performance 92–100 (75 on the slowest phone profile) |

| Accessibility (WCAG 2.2 AA, what a machine can check) | Every page of both apps, in light, dark, at 320 px wide and by keyboard alone: nothing found. **Not yet looked at by a person who uses a screen reader** |

**Built but not yet tried for real:** push on a physical Android phone and iPhone; a live
PostHog project; live Gemini calls through the new AI limits. Tests cover each with
stand-ins. Try all three on staging before students do. The same goes for the alumni
app's bulk email and its bounce reports, which need a Resend account, for Google and
Outlook calendars (§4b), and above all for **Razorpay payments, refunds and regular gifts** (§4c), donation receipts and the tax
statement, which no accountant has seen yet (§4d), and direct
uploads to Cloudinary, which have only met stand-ins.

A college's own web address shows its look before sign-in (tested on a local address);
not yet tried with a real domain. Logo uploads need Cloudinary keys and have not been
tried live.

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
npm run db:migrate
```

```bash
npm run seed    # demo campus; every account's password is seedpassword123 (choose SEED_PASSWORD for a database online)
```

```bash
npm run dev     # the student app, http://localhost:3000
```

```bash
npm run dev:alumni   # the alumni app, http://localhost:3001
```

To open the Platform page locally, make a seeded account an operator, then go to
`/platform` and set up two-step verification:

```bash
npm run platform:grant -- devansh@iima.ac.in
```

Demo accounts:

| Account | Role |
| --- | --- |
| `sneha@iima.ac.in` | First-year with bookings, tasks, a pipeline |
| `priya@iima.ac.in` | Senior who hosts mocks |
| `ananya@iima.ac.in` | Senior and moderator |
| `placements@iima.ac.in` | Placement office — campus report |
| `admin@iima.ac.in` | Admin — asks for two-step setup on first visit to `/admin` |
| `kabir@iima.ac.in` | Says they are an alum; nobody has confirmed it. In the alumni app, sees only how to get confirmed |
| `alumni@iima.ac.in` | Alumni office — asks for two-step setup on first visit |
| `nandini@example.com` | Alum, batch of 2015 |
| `alumni@iimb.ac.in`, `leela@example.com` | Another college's alumni office and alum — see none of the above |
| `devansh@iima.ac.in` | First-year, three weeks into a mentoring programme with Nandini |
| `rohan@iimb.ac.in` | Another campus (IIM Bangalore) — sees none of the above |

## 4. Ship it to production

> **Upgrading an existing Vercel project to 0.5.0:** the code moved into `apps/`. Before
> deploying, set Settings → Build and Deployment → **Root Directory** to `apps/student`,
> or the build fails.

Recommended: **Vercel** for the app, **MongoDB Atlas** for the database. A Docker
image and `docker-compose.yml` exist for any other host.

1. **Database.** Create an Atlas cluster (a paid tier, for backups), a database user,
   and allow Vercel's IPs (or `0.0.0.0/0` with a strong password). Copy the
   `mongodb+srv://` string.
2. **App.** Import the GitHub repository into Vercel, set **Root Directory** to
   `apps/student`, and set the environment variables (§5). Deploy.
3. **Schema.** First rehearse on a copy (§4a), then, from your machine with
   `MONGODB_URI` pointing at production:
   ```bash
   npm run db:migrate && npm run db:indexes
   ```
   Repeat on every deploy that adds a migration or index. Version 0.5.0 adds one: it
   turns colleges into records and gives every account a membership. The previous
   release keeps working on a migrated database, so migrate first, then deploy **straight
   after**. Do not change roles or suspend anyone in between: the old release does not
   write to memberships, so the new one would not see it.
4. **First operator and admins.** Register your own account, then:
   ```bash
   npm run platform:grant -- you@example.com
   ```
   Open `/platform`, set up two-step verification, set the college's email domain, and
   **Invite** its first admin.
5. **Domain.** Add your domain in Vercel; set `APP_URL` to `https://your-domain`.
6. **Email.** In Resend, verify your domain (SPF and DKIM records) so mail is not
   flagged as spam; set `RESEND_API_KEY` and `EMAIL_FROM`.
7. **Reminders hourly.** In GitHub → Settings → Secrets and variables → Actions, add
   `APP_URL` and `CRON_SECRET` (same value as in Vercel). Vercel's free plan only runs
   crons daily; the GitHub workflow runs them hourly.
8. **Monitoring.** Point an uptime monitor at `https://your-domain/api/health`; set the
   Sentry DSNs and route alerts to a person.

9. **Alumni app, when wanted.** A second Vercel project from the same repository with
   Root Directory `apps/alumni`, the same `MONGODB_URI`, `AUTH_SECRET` and
   `DATA_ENCRYPTION_KEY`, and its own `APP_URL`. Set `STUDENT_APP_URL` and
   `ALUMNI_APP_URL` on both. Then switch on **Alumni app** for a college on `/platform`,
   and give someone there the **Alumni office** role. Also:
   - Run `npm run db:indexes` first. Version 0.6.0 adds collections and indexes, and no
     data migration.
   - **Bounces.** In Resend → Webhooks, add `https://<alumni address>/api/webhooks/resend`
     for `email.bounced` and `email.complained`, and set its signing secret as
     `RESEND_WEBHOOK_SECRET`. Without it, dead addresses keep being written to, which
     harms delivery for every college.
   - **Hourly work.** Add `ALUMNI_APP_URL` to the GitHub Actions secrets, so long mailings
     and imports carry on every hour instead of once a day.
10. **A college's own address, when wanted.** Add the domain to the Vercel project, point
    its DNS there, and enter it on `/platform` under **Web address**. For Google or
    Microsoft sign-in, add that address's redirect URI with the provider too.

### 4a. Staging, and trying database changes on real data

A staging site is a second copy where mistakes cost nothing. **[STAGING.md](STAGING.md) is the
click-by-click version**; in short:

1. Create a **separate** Atlas database for it.
2. Create a second Vercel project (Root Directory `apps/student`) with its own
   `AUTH_SECRET`, `APP_URL` and `MONGODB_URI`, plus `APP_ENV=staging` and
   `STAGING_EMAIL_ALLOW=<your address>`. Leave the Pusher, VAPID and PostHog keys empty.
3. Check that every page says "Staging" at the top.

`APP_ENV=staging` labels every page, hides the site from search engines, and holds back
all email except to the addresses listed, so real people on a copied database get
nothing.

Before migrating production, rehearse on a copy of its data. Restore an Atlas backup
into the staging database, point `MONGODB_URI` at that, and run:

```bash
npm run db:rehearse
```

It copies the database beside itself (`<name>-rehearsal`), applies the pending changes,
undoes the last, applies it again, checks that every account and membership is as it
was, and drops the copy. It never writes to the database it copies.

### 4b. Calendars, when wanted

People can connect Google Calendar or Outlook, so sessions appear there with a meeting link
and nobody is booked when they are busy. It uses the same keys as "Continue with Google /
Microsoft" and stays off until you list the provider in `CALENDAR_SYNC` on **both** apps.

**Google** (console.cloud.google.com, the project that holds your sign-in client):

1. Enable the **Google Calendar API**.
2. On the consent screen, add the scopes `calendar.events.owned` and `calendar.freebusy`.
3. On the client, add the redirect address `<address>/api/calendar/callback` for each app,
   and for each college with its own address.
4. Set `CALENDAR_SYNC=google`, and try it with test accounts.
5. Ask Google to verify the app. Calendar scopes count as sensitive. Until it is verified,
   expect a warning screen and a cap on how many people can connect. Check Google's current rules
   and allow time for this before a launch.

**Microsoft** (portal.azure.com, your app registration):

1. Add the delegated Microsoft Graph permissions `Calendars.ReadWrite` and `offline_access`.
2. Add the same redirect addresses under Web.
3. Set `CALENDAR_SYNC=google,microsoft`. Some colleges' IT departments must approve an app
   before their people can use it.

Versions 0.7.0 to 0.10.0 add collections and indexes, and no data migration: run `npm run db:indexes`.
**Version 0.11.0 changes data:** run `npm run db:migrate`, then `npm run db:indexes`, before it goes live.
Version 0.12.0 adds one collection: run `npm run db:indexes`. **Version 0.13.0 changes the data:** run `npm run db:migrate`, then `npm run db:indexes`, before it goes live. Everyone already there becomes a management student, which an admin can correct under Admin → People → **⋯** → **Correct their course**. Students are asked once before their next use of the AI.
**Version 0.14.0 changes the data too:** `npm run db:migrate`, then `npm run db:indexes`. Replies and reactions leave the posts they were stored in, and each pair of people gets one conversation. Both can be undone. The weekly league starts from zero once, as it does every Monday. Version 0.15.0 changes no data.
**Version 0.16.0 adds to it:** `npm run db:migrate`, then `npm run db:indexes`. Interview questions and resources keep the words they are found by. Until that has run, search does not find the older ones. Version 0.17.0 changes no data.
**Version 0.18.0 adds to it:** `npm run db:migrate`, then `npm run db:indexes`. Alumni profiles keep the words they are found by. Until that has run, the search in the alumni directory finds only people who joined or changed their profile since. Versions 0.19.0 to 0.23.0 change no data and add indexes, 0.21.0 one collection, 0.22.0 two, and 0.23.0 three: run `npm run db:indexes`.
Once a college's alumni app is on, referrals are posted there; the student jobs board says so.

### 4c. Payments, for each college

Nothing to set up on the server except `DATA_ENCRYPTION_KEY`, which seals the keys. Each college
uses its own Razorpay account, and its alumni office connects it:

1. In Razorpay, start in **test mode**: Account and Settings → API Keys → generate a key.
2. In the alumni app: Office → Payments → **Setup**. Enter the key and secret.
3. The screen then shows an address and a secret, **once**. In Razorpay → Webhooks, add them, and tick
   `payment.captured`, `order.paid`, `refund.processed` and `refund.failed`.
4. Fill in what receipts say: registered name, address, state, GSTIN if there is one, and SAC codes.
   **Have the college's accountant confirm** the GST rates, SAC codes and a sample invoice.
5. Publish a small paid event, pay with a test card, refund it, and check that **Last heard from
   Razorpay** has a time. Then use **Check** under Check and export.
6. Repeat with live keys, and one real ₹1 payment and refund, before selling anything.

**Do steps 1 to 6 before relying on this.** It was built from Razorpay's published SDK and tested
against a stand-in; it has never met the real service. Look hardest at three things: that the form
loads on the payment page (its security policy names `*.razorpay.com`), that late payments are sent
back, and that the webhook arrives.

Unpaid places are let go, waiting people offered them, and missed payments picked up by
`/api/cron/jobs`, so the hourly call to the alumni app (step 9 above) matters once tickets cost money.

### 4d. Donations, for each college that wants them

Do §4c first. Then, with the college's accountant in the room:

1. Alumni app: Office → Giving → **Set-up**. Enter the college's PAN and its approval number for tax
   deductions. Without the number, receipts say there is no deduction.
2. Press **See a sample receipt** and have the accountant read it. With live keys no appeal opens
   until someone has written down who checked it, and changing the details asks again.
3. **Regular gifts taken by the bank** need Razorpay's Subscriptions product, which the college asks
   Razorpay to switch on. Then switch it on in Set-up, and tick `subscription.charged` on the webhook.
   Without it, donors are reminded instead, which needs nothing.
4. **Foreign gifts** need the college's own FCRA registration, and a second Razorpay account paying into
   its designated FCRA account at State Bank of India, New Delhi. Enter the number, and the second
   account's box appears. The same keys cannot be used for both.

The tax wording, form numbers and codes are in one file, `packages/core/src/giving/law.ts`: section 133,
Form 113 and Form 114 under the Income-tax Act 2025, as they stood in December 2026. They were checked
against search results from the government's own pages, not the full text. **Have an accountant confirm
them now, and again each April.**

### 4e. Charging colleges

Nothing is charged until you say so, and no price is written in the code.

1. `/platform` → **Billing** → Payments → Setup: connect **your own** Razorpay account, and enter what your
   invoices say. GST is added only if you enter a GSTIN.
2. **Bank and rules:** the account for transfers, days of grace, and where questions go.
3. **Prices:** one for each thing a college can buy, for a year. A price can be for one college only.
4. Put each college on a **Pilot**, so it has an end date. Colleges without one are never asked to pay.
5. **Start charging.** Trials already over get the days of grace from that day.

A college pays online, which starts its plan at once, or by transfer. For a transfer it gets a proforma
invoice, and you press **It has arrived** when your bank shows the money. The alumni app's hourly job
notices online payments, and the student app's tells admins what is coming and applies the rules, so both
matter here.

### 4f. App stores, when you want them

Both apps already install from the browser on any phone, with their icon and full screen. A store
listing adds being found there. The website stays the app: a store version is a thin shell around it.

**Ready here:** icons and app details; proof that the app and the site are yours (`ANDROID_APPS` and
`APPLE_APPS`, §5); a public page on leaving, `/legal/delete-account`; reporting and blocking; and a yes
before anything goes to the AI.

**Android first.** You need the live address and a Google Play developer account. Google calls this kind
of app a Trusted Web Activity; its Bubblewrap tool makes one from the site's address. Put the fingerprint
from Play Console's app signing page in `ANDROID_APPS`, or the app shows an address bar. A copy you
signed yourself, for testing, has a fingerprint of its own: add both, with `+` between them.

**iPhone is harder,** and worth asking whether you need it. Apple turns down apps that are only a website,
so it takes a Mac, a real app project and something the site cannot do. Three of its rules touch these apps:
- **Gifts** may be taken inside an app only by nonprofits Apple has approved. Otherwise the gift has to open in Safari.
- **Plans, memberships and tickets:** real events and services may be paid for outside Apple's system. Whether
  an alumni membership counts is Apple's to say; ask before building.
- **Single sign-on:** offering Google sign-in can mean offering a second, private one. Education apps with
  required accounts are excepted.

Google's own rules could not be opened from here. Read its pages on user content, AI-generated content,
account deletion and payments before the first submission.

### 4g. Hindi

The way in to the alumni app (signing in, joining, asking to join, stopping emails) is written in Hindi and
switched off. To switch it on: have a native reader check `packages/core/src/i18n/hi.ts`, above all the part
called *Agreeing*, then set `LANGUAGES=en,hi`. A picker appears on those pages, and what someone agreed to
is recorded with the language they read it in.

To translate another screen, put `say('…')` round its words and add them to `hi.ts`. The English stays in
the screen and is the key. Tests fail if a phrase has no Hindi, or if the English is reworded and the Hindi
left behind. Both apps have about 3,000 phrases, 16,700 words, in all; about 160 phrases are done.

## 5. Environment variables

Full list with comments in `.env.example`. Validated at boot by `packages/core/src/env.ts`,
which fails with a readable message.

| Variable | Needed | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | **Required** | Database |
| `AUTH_SECRET` | **Required** | Signs sessions. 32+ chars. Rotating it signs everyone out |
| `DATA_ENCRYPTION_KEY` | **Set in production** | Encrypts two-step secrets. Keep separate from `AUTH_SECRET`; never rotate without a re-encryption plan |
| `APP_URL` | **Set in production** | Public `https://` origin |
| `STUDENT_APP_URL`, `ALUMNI_APP_URL` | With both apps | Where each lives, so an invitation points to the right one |
| `SUPPORT_EMAIL` | **Set in production** | An address someone reads. Shown on the privacy pages, and in `/.well-known/security.txt` for reports of security problems |
| `LANGUAGES` | Optional | Languages people can choose, such as `en,hi`. English is always on. See §4g first |
| `ANDROID_APPS`, `APPLE_APPS` | With a store app | Proof that it and the site are yours. See §4f |
| `APP_ENV`, `STAGING_EMAIL_ALLOW` | Staging only | See §4a. `APP_ENV` must be set when building |
| `CAMPUS_EMAIL_DOMAINS` | Older way | `iima.ac.in=IIM Ahmedabad,…`. Still works for the original colleges; set domains on `/platform` instead. A college needs one for single sign-on |
| `ALLOWED_EMAIL_DOMAINS` | Recommended | Who may register at all |
| `APP_TIME_ZONE` | Recommended | Default `Asia/Kolkata`; when "today" rolls over |
| `RESEND_API_KEY`, `EMAIL_FROM` | **Set before anyone real joins** | Email; turns on address confirmation. Without it nobody has to prove an address is theirs, so anyone could sign up with a made-up address at a college's domain |
| `RESEND_WEBHOOK_SECRET` | With the alumni app | Proves bounce reports come from Resend |
| `MAIL_DAILY_LIMIT_PER_COLLEGE` | Optional | Bulk emails a college may send in 24 hours. Default 2,000 |
| `CRON_SECRET` | Recommended | Authenticates the digest and reminder jobs |
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | Recommended | Error tracking (server, browser) |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | Optional | Readable stack traces (source maps at build) |
| `UPSTASH_REDIS_REST_URL`, `_TOKEN` | Optional | Counts every rate limit across servers. Without it the database counts the ones that matter for safety |
| `AUTH_GOOGLE_ID`, `_SECRET` | Optional | "Continue with Google". Redirect URI `<APP_URL>/api/auth/callback/google` |
| `AUTH_MICROSOFT_ENTRA_ID_ID`, `_SECRET`, `_ISSUER` | Optional | "Continue with Microsoft". Redirect URI `<APP_URL>/api/auth/callback/microsoft-entra-id` |
| `CALENDAR_SYNC` | Optional | `google`, `microsoft`, or both: calendars people can connect. See §4b first |
| `GOOGLE_GENERATIVE_AI_API_KEY`, `GEMINI_MODEL` | Optional | AI interview and resume roast. Pin the model id |
| `AI_DAILY_LIMIT_PER_PERSON`, `AI_MONTHLY_LIMIT_PER_CAMPUS` | Optional | Bound the AI bill. Default 60 a day and 10,000 a month |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Recommended | Push notifications. `npx web-push generate-vapid-keys`; never change them later, or every device stops receiving |
| `POSTHOG_KEY`, `POSTHOG_HOST` | Optional | Product analytics, without names or emails |
| `CLOUDINARY_*` | Optional | Logos, study files up to 25 MB, and event photos up to 15 MB. Without them those buttons say so |
| `PAYMENTS_STAND_IN`, `FILE_STORE_STAND_IN` | Tests only | Accept only an address on the same machine |
| `PUSHER_*`, `NEXT_PUBLIC_PUSHER_*` | Optional | Messages and notifications the moment they are sent. Without it, an open chat asks every 3 to 30 seconds and the bell every minute |

## 6. How it is built

**Stack:** Next.js 16.4 (App Router, `proxy.ts`), React 19.2, TypeScript, MongoDB via
Mongoose 9, Auth.js 5 (pinned beta), Zod 4, Vercel AI SDK with Gemini, Resend,
Pusher, Cloudinary, web-push, Sentry, Playwright, migrate-mongo.

> **Read first:** `AGENTS.md`. This Next.js version differs from older ones (for
> example, `middleware.ts` is now `proxy.ts`). The bundled docs are in
> `node_modules/next/dist/docs/`.

```
apps/student/        the student app
  src/app/           pages, and API routes through one wrapper
  src/components/    layout, game, security, season, college, …
  src/lib/           its own rules: game, companies, season, scheduling, jobs
  tests/  e2e/       unit + integration (node:test); Playwright
apps/alumni/         the alumni app
  public/sw.js       keeps tickets, cards and the door for use without a signal
  src/lib/door/      the door's list on the phone, the camera, and sending later
  src/lib/imports/   reading, checking, importing and undoing a list
  src/lib/joining/   personal links, requests, vouching, the queue
  src/lib/people/    directory, profile, chapters
  src/lib/feed/      posts and who they are for
  src/lib/mail/      who may be emailed, sending, bounces, unsubscribing
packages/core/src/   shared by both; never imports from an app
  api/handler.ts     route() — auth, membership, roles, two-step, validation, limits
  apps.ts            which app is running, and who may use each
  auth.ts            Auth.js: providers, SSO sign-in rules, token refresh
  alumni/            matching people to records, who sees what, consent, leaving
  institutes/        colleges: lookup by key, host or email; who may sign up
  membership/        who belongs where; the only code that changes it; moving up a year each July
  portals/           each field of study, and what someone studies
  feed/              which colleges share a feed; replies and reactions
  messaging/         sending, conversations, reading a thread back
  league/            the weekly league, added up as points arrive
  cache.ts           `remember()`: figures many people ask for, worked out once in a while
  batches.ts         doing something for very many, a few at a time
  invitations/       inviting people, and accepting
  platform/          creating and changing colleges; operators
  plans/             what is counted, and what each plan allows
  branding/          a college's colour turned into readable shades
  jobs/queue.ts      background work
  sessions/          booking, cancelling, feedback; what each kind of session allows
  mentoring/         offers, matching, office hours, programmes
  referrals/         openings, requests, CVs
  events/            booking, places, the waiting list, running events, the door, photos
  payments/          Razorpay, settling, refunds, GST, invoices, checking the books
  dues/              membership plans, terms and cards
  giving/            appeals, gifts, promises, receipts, the tax statement, and the law behind them
  billing/           what colleges pay the platform: prices, standing, buying, transfers
  uploads/           files sent straight to the file store
  cv/                the CV studio: what a CV holds, versions, the college's format, checks, job matching
  practice/          group discussions and cases: kinds, topics, the clock, marks
  cards/             flashcards, and when each comes back
  lessons/           what each field learns, what colleges add, how it is marked, how far someone is
  league/            the weekly league: rungs, tables of thirty, who moves
  enquiries/         colleges that asked for a demo
  reporting/         the alumni office's figures, and how a trial is going
  reputation/        what counts as help, and what it is called
  calendars/         Google and Microsoft, and keeping both sides' calendars right
  routes/            endpoints both apps serve
  notify/ push/      notification channels
  ai-usage/          AI limits and the usage report
  analytics/         what is counted, and where it goes
  admin/ security/   the admin rules; two-factor, sessions
  models/            Mongoose models
packages/ui/src/     design tokens, primitives, and the sign-in pages both apps use
migrations/          data migrations (migrate-mongo)
scripts/             seed, index sync, rehearsal, restore check, platform access, load test
```

**The seams that matter** — each is the one place to change a whole behaviour:

| Seam | What it owns |
| --- | --- |
| `route()` in `packages/core/src/api/handler.ts` | Every API request: session → the caller rebuilt from the database (never trusted from the token) → role checks → two-step step-up for admin/moderator routes → input validation → rate limit → uniform JSON errors |
| `notify()` in `packages/core/src/notifications.ts` | Every notification: preferences, the in-app record, then each channel in `CHANNELS` |
| `award()` in `apps/student/src/lib/gamification.ts` | Every point and XP grant, idempotent per entity via a unique index |
| `recordAudit()` in `packages/core/src/audit.ts` | The append-only audit log; never throws |
| `reportError()` in `packages/core/src/observability/report.ts` | Errors to logs and Sentry |
| `REGISTRY` in `packages/core/src/sso.ts` | Sign-in providers |
| `aiMeter.run()` in `packages/core/src/ai-usage/meter.ts` | Every AI call: limits before, usage after |
| `COMPANY_SOURCES` in `apps/student/src/lib/companies/sources.ts` | What a company page shows |
| `PLAN_RULES` in `apps/student/src/lib/season/plan.ts` | What today's plan can suggest |
| `track()` in `packages/core/src/analytics/track.ts` | Every analytics event, opt-out included |
| `JOB_HANDLERS` in `apps/student/src/lib/jobs/handlers.ts` | What background work exists |
| `PORTALS` in `packages/core/src/portals.ts` | A field of study: its words, courses, career paths, practice, exams, AI and colour. A new field is one file and one line |
| `place()` in `packages/core/src/portals/studies.ts` | What follows from a course and a year: the batch, and whether someone is far enough along to host |
| `feedFor()` in `apps/student/src/lib/feed/access.ts` | Who may read a post, and so answer, react to and report it |
| `sharedFeedOf()` in `packages/core/src/feed/reach.ts` | Which colleges share a feed |
| `remember()` and `forget()` in `packages/core/src/cache.ts` | What is worked out for a whole college and may be a few minutes old. Never anything about one person |
| `oneMore()` and `pageFrom()` in `packages/core/src/api/handler.ts` | Whether a list has more, without counting it |
| `read()` in `packages/ui/src/client/answers.ts` | What each page last saw, shown at once and refreshed behind it |
| `NAV_GROUPS` in `apps/student/src/components/layout/navigation.ts` | Every page there is: the menu, the phone's tabs, the "More" sheet and quick find all read it. `also` holds the other words people look for it by |
| `useCampusFinds()` in `apps/student/src/lib/client/find.ts` | What quick find looks through besides pages |
| `APPS` in `packages/core/src/apps.ts` | Each app's name, who may use it, whether anyone can sign up |
| `PLANS` and `METRICS` in `packages/core/src/plans/registry.ts` | What is counted and allowed |
| `memberRoute()` in `apps/alumni/src/lib/member.ts` | Every alumni request: turns away anyone not confirmed |
| `profilesMatching()` and `keepFindable()` in `packages/core/src/alumni/findable.ts` | What alumni are found by |
| `GROUPS` in `apps/alumni/src/components/office/OfficeTabs.tsx` | The alumni office's pages, and which belong together |
| `redact()` and `readableWhere()` in `packages/core/src/alumni/visibility.ts` | Who sees a hidden field, and who can search by it |
| `AUDIENCES` in `packages/core/src/alumni/audiences.ts` | Who a post can be for |
| `MAIL_KINDS` in `apps/alumni/src/lib/mail/recipients.ts` | Which kinds of bulk email exist, and who each may reach |
| `PURPOSES` in `packages/core/src/alumni/purposes.ts` | What people are asked to agree to. Raise the version when the wording changes |
| `AREAS` in `packages/core/src/account/lifecycle.ts` | What a data export and an account deletion cover |
| `sessionService()` in `packages/core/src/sessions/service.ts` | Everything that happens to a session, in either app |
| `ORIGINS` in `packages/core/src/sessions/origins.ts` | How a published slot differs from office hours |
| `SIGNALS` in `packages/core/src/mentoring/matching.ts` | Why one mentor is suggested before another |
| `PROGRAMME_MOVES`, and `MOVES` in `packages/core/src/referrals/states.ts` | What can follow what, and who may say so |
| `SOURCES` in `packages/core/src/reputation/help.ts` | What earns standing for helping |
| `CalendarProvider` in `packages/core/src/calendars/provider.ts` | What a calendar must be able to do. Another is one more class |
| `REMINDER_RULES` in `apps/student/src/lib/jobs/reminders.ts` | What reminders exist |
| `PaymentProvider` in `packages/core/src/payments/provider.ts` | What a payment company must be able to do. Another is one more class |
| `settle()` in `packages/core/src/payments/settle.ts` | The only way a payment becomes paid |
| `DELIVERIES` in `packages/core/src/payments/deliveries.ts` | What is handed over when something is paid for, and taken back. Something new to sell is one more entry |
| `LAW` in `packages/core/src/giving/law.ts` | What tax law says about donations: sections, forms, donor numbers, wording. **The one place to change when the law does** |
| `PAPERS` in `packages/core/src/payments/papers.ts` | What a receipt says beyond the ordinary, by what was paid for |
| `RecurringProvider` in `packages/core/src/payments/provider.ts` | Collecting by itself. Apart from `PaymentProvider`, because not every account can |
| `standingOf()` in `packages/core/src/billing/standing.ts` | Whether a college is free, on trial, paid, or on hold |
| `PLATFORM` in `packages/core/src/billing/platform.ts` | The name the platform's own money is kept under, so it uses the same code as a college's |
| `runBy()` in `packages/core/src/events/people.ts`, and `organiserRoute()` in `apps/alumni/src/lib/organiser.ts` | Who may run which events |
| `UPLOAD_KINDS` in `packages/core/src/uploads/kinds.ts` | What can be uploaded, how big, and who can open it |
| `SECTION_META` in `packages/core/src/cv/content.ts` | What a CV can hold. `CV_CHECKS` beside it is what the checker says |
| `KIND_META` in `packages/core/src/practice/kinds.ts` | Each kind of group practice: its clock, its marks, how many people. Topics are in `topics.ts` |
| `review()` in `packages/core/src/cards/schedule.ts` | When a flashcard comes back |
| `isRight()` in `packages/core/src/lessons/mark.ts` | Whether an answer is right, for the page and the server alike |
| `exerciseSchema` in `packages/core/src/lessons/write.ts` | What a question has to be, whoever writes it |
| `moveOf()` in `packages/core/src/league/tiers.ts` | Who goes up a rung, and who goes down |
| `READINESS_STEPS` in `apps/student/src/lib/readiness/steps.ts` | What being ready means, for the student's own list and for staff figures alike |
| `protect()` in `apps/student/src/lib/readiness/protect.ts` | What keeps group figures from pointing at a person. **Every new breakdown for staff goes through it** |
| `REPORT_TARGETS` in `apps/student/src/lib/moderation/targets.ts` | What can be reported, how a moderator sees it, and how it is taken down |
| `officeReport()` in `packages/core/src/reporting/report.ts` | Every figure in Insights and its download. Each subject is its own file beside it |
| `STEPS` in `apps/alumni/src/components/office/FirstSteps.tsx` | What a new alumni office is told to do first |
| `ALUMNI_CHORES` in `packages/core/src/alumni/chores.ts` | What the alumni app does regularly |

**Data model, briefly:** `Institute` (a college: name, domains, look, apps, plan),
`User` (profile, memberships, preferences, game state, two-step), `Invitation`,
`UsageCounter`, `BackgroundJob`, `InterviewSlot` (mock sessions and feedback), `Application` (pipeline and
rounds), `InterviewQuestion`, `Offer`, `Post`, `PostReply`, `PostReaction`, `Message`, `Conversation` (the last message
between two people, and what each has not read), `WeekScore` (one person's points this week), `StudyRoom` and
`RoomMessage`, `Resource`, `Task`, `CaseComp`, `Job`, `Bounty`, `Whisper`, `Contact`,
`Report`, `Notification`, `LedgerEntry` (every point earned — also the activity
history behind engagement), `PlacementSeason`, `CompanyVisit`, `AiUsage`,
`AiQuotaCounter`, `PushSubscription`, `AuditLog`, `ReminderLog`, `StepUp`, `Cv` (one per person per
college, with its versions), `PracticeGroup`, `PracticeRating`, `Deck`, `Card`, `DeckStudy`,
`CardMemory` (how well one person knows one card), `LessonProgress` (one per person per lesson), `CollegeUnit` (lessons a college wrote), `LessonStat` (counts per college and lesson, no people),
`WeekScore` and `LeagueTable` (the league, sixty days of it),
`Enquiry` (a college that asked for a demo; deletes itself), `ReadinessSnapshot` (one a day, already safe to show).

For the alumni app: `AlumniRecord` (the college's line about someone, account or not),
`AlumniProfile` (what a member says about themselves, and their privacy), `AlumniImport`,
`JoinRequest`, `ConsentRecord`, `Chapter`, `AlumniPost`, `Segment`, `Campaign`,
`MailDelivery`, `MailSuppression`.

Between the two: `MentorOffer`, `MentorMonth` (requests taken this month),
`MentoringProgramme`, `ReferralOpening`, `ReferralRequest`, `CvFile` (kept in the database, 2 MB
each), `CalendarConnection` and `CalendarEntry`. Office-hour chats are `InterviewSlot`s too.

Events and money: `AlumniEvent`, `EventBooking` (one per person per event, with their guests),
`EventPhoto`, `DuesPlan`, `DuesMember`, `PaymentAccount` (sealed keys), `BillingProfile`, `Payment`,
`Refund`, `Invoice` (invoices, receipts and credit notes; never edited), `Upload`, `GivingProfile`,
`Appeal`, `Gift` (one each time money arrives), `Pledge` (promises and regular gifts), `PlatformBilling`,
`Offering` (a price), `CollegePlan`.

### How it holds up with many people

Measured on one local server and database holding 41 colleges, 90,000 people and over a million rows.

| What | Before 0.14.0 | Now |
| --- | --- | --- |
| A page of the feed | 394 ms, 3.8 MB | 23 ms, 12 KB |
| Lists of interview questions and resources | 100 to 280 ms | 12 to 17 ms |
| Standings across all colleges | 140 to 316 ms | about 14 ms |
| Asking whether there is anything new, in a chat or for the bell | | about 13 ms, under 1 KB |
| Reminders to 900 people | only the first 500 of each kind were ever sent | all, in 1.5 s |

What a page downloads the first time, compressed, is about 215 KB of code, of which 125 KB is the framework, and
73 KB of font. On a mid-range phone on slow 4G that shows the content in about 2.8 seconds, and in 0.6 on a later
visit. `tooHeavy` in `packages/core/src/testing/weight.ts` holds the ceilings, and a browser test keeps to them.

At one college with 15,000 members and a list of 60,000, measured the same way:

| What | Before 0.18.0 | Now |
| --- | --- | --- |
| Finding a mentor, among 300 | 51 ms | 16 ms |
| A search in the alumni directory, database time | 117 ms | about 10 ms |
| A page of the alumni directory | read all 12,783 people | reads 24 |
| A page of the alumni feed | read all 1,408 posts | reads 21 |

The rules that keep it so, for whoever adds the next page:

- **A list is read by an index, in the order it is shown,** a page at a time. Ask for one more than you show
  (`oneMore`) instead of counting everything.
- **Nothing that grows lives inside something else.** Replies, reactions and scores have collections of their own.
- **What a whole college asks for is worked out once** every few minutes (`remember`), or kept up to date as
  it changes. Each server remembers for itself, so two may differ by those few minutes.
- **Search is by the beginnings of words,** inside one college: `foundBy` and `matching` in
  `packages/core/src/search/words.ts`. "mark siz" finds "Size the market", in milliseconds among 33,000 questions.
  The alumni directory does the same with `profilesMatching` in `packages/core/src/alumni/findable.ts`. Where someone works is kept apart there, and searched only
  by those it is open to. Call `keepFindable` after writing to a profile.
- **People are looked up by who they are,** with `membersAmong`, never by "everyone at the college who is one of these": the database may
  then read the whole college. `rowsLookedAt` in `packages/core/src/testing/whole-reads.ts` lets a test say how many rows something may read.
- **An open page asks for news with `useNews`,** which slows down while nothing happens and stops while nobody is looking.
- **Anything done for everyone is done in batches,** can stop part-way, and carries on at the next run.

### The first day, at a college with nothing in it

Someone who signs up is shown onboarding on its own, with no menu around it. Today, the tab beside the path, then opens with a short list of what to do first: `apps/student/src/lib/start/steps.ts` has one list each for a junior, a senior, the placement office and an admin. Each step finds out from the data whether it has happened, and a new step is a new entry. A student sees the list for 30 days at most, and staff until all of it is done. Panels with nothing to say are left out until there is something.

Staff, which means an admin or the placement office, have an app of their own inside the student one. `studentOnly` in `components/layout/navigation.ts`
marks the pages their menu leaves out, and `tabsFor` gives them their own tabs on a phone. Points, streaks and badges are not shown to them, and Season
and the profile leave out what is for people who study there. Their home page (`components/today/StaffToday.tsx`) starts with what is waiting for them. The daily quests leave out what a college has none of yet, such as reacting to posts where nobody has posted: a quest says so with `needs` in `lib/game/quests.ts`, and `lib/game/needs.ts` looks it up once for each college and day.

### Lessons and the look

`packages/core/src/lessons` has all of it. A unit is three lessons in `content/`, written with `choose`, `fill`, `judge`, `match` and
`order`. **The right answer is written first,** and the page mixes them up. `course.ts` says which units a field has, and
`tests/unit/lessons.test.ts` reads every question for what a person would miss: two answers alike, a gap left out, no reason given.
The review at the end of a unit is made from its lessons. Every unit can be started at any time; inside one, each lesson opens the next.

The page has the whole lesson from the start and marks it itself, so it goes on without a signal. The first answer to each question is
sent at the end, and the server marks them again before it gives any XP. Somebody who looks for the answers in the browser can find
them; all it gets them is ten points. There are no lives to lose, on purpose: they punish the people who need the practice.

How playful the student app looks is settings, not separate components: `app/play.css` turns up `--stroke`, `--lip` and `--heavier`,
which every button, card and heading in `packages/ui` reads. The alumni app leaves them as they are in `base.css`.
New CSS writes `border: var(--stroke) solid var(--line)` and `font-weight: calc(600 + var(--heavier))`.

**Lessons a college writes** are a `CollegeUnit`, held to `exerciseSchema` like ours, and they stand in front of ours on the path
(`unitsFor` in `lessons/service.ts`). Each question keeps a name of its own, so moving it does not mix up who got it wrong. What
staff see is counted in `LessonStat` as lessons are finished, first goes only, without a word about who: `shareOf` says nothing
about fewer than ten people, rounds the rest, and never says "all" or "none".

### The league

It is for people who ask to be in it, and only ever holds people from one college. The first XP of a week seats someone at a table of
up to thirty on their own rung (`league/tables.ts`). When the week is over, the top third goes up, never more than ten, and only with
50 XP. The last five of a table of twenty or more go down one. Whoever earned nothing sat nowhere, so a week off costs nothing.
A table is settled by the daily job, or by the first of its people to come back, whichever is sooner, and comes out the same either way.
Going down is never announced. Rungs and rules are in `league/tiers.ts`.

The daily reminder (`apps/student/src/lib/jobs/lesson-reminders.ts`) is the only thing the app sends about a habit. It goes to people who
picked an hour, once a day, and not once they have done a lesson. It needs the scheduled jobs to run every hour: once a day, as on
Vercel's free plan without the GitHub workflow, reaches only those who picked about that hour.

### Selling it

Anyone can play the first lesson of a field at `/try/<field>` without an account. `/colleges` is for the people who buy: what each
office gets, how a pilot works, and a form. What it sends is under **Platform → Enquiries**, where the team moves it from New to
Signed up, keeps notes, and starts the college from it; every operator gets a notification and an email. An enquiry deletes itself a
year after the last word, or six months once it is settled. The figures on that page are counted from the lessons, so they stay true.
Nothing on it is a customer's name or a quote, because there are none yet. Add them when there are, with their permission.

**Showing it.** `npm run demo` builds Demo University, a whole made-up college, or puts it back as it was; [`DEMO.md`](DEMO.md) says who
to sign in as and what to show. It is meant to live beside real colleges. `demo` on its record is what keeps it apart, and
`packages/core/src/institutes/demo.ts` says who may meet whom: anything new that crosses colleges has to ask it, with `openTo` in a
query or `mayMeet` for one thing. Its own feed, no bill, and bulk email that never leaves follow from the same flag. No screen can set
it. What it is made of is in `scripts/demo`, one file to a subject. Chance there comes out the same every time, dates are counted from
today, and accounts keep their ids, so whoever is signed in stays signed in. A new kind of record that names a person has to go into
`BY_PERSON` in `scripts/demo/clear.ts`, or a test fails. Every address in it ends in `.example`, which nobody can own, and neither app
sends email to those.

### Reports and what is decided about them

`lib/moderation` in the student app has all of it: `file.ts` takes a report, `queue.ts` lists what waits and what was decided, and `decide.ts` settles it. Something
reported by ten people is there once, and one decision closes all ten and tells everyone who sent one. What was hidden can be put back under **Decided**, and is then not taken away
again by more reports, only by a moderator. The exception is a practice topic, whose words are replaced when it is hidden. A suspended account is restored by an admin, under **Admin → People**.
Something new to report is an entry in `REPORT_TARGETS`, with `hide` and `show`, and a new kind of decision is an entry in `RULES`.

The alumni app has the same for its own posts, in `apps/alumni/src/lib/feed/reports.ts`: what the office hides is under **Hidden** and can be put back, one reply can be hidden
without the post, and a post the office has looked at is no longer hidden by reports alone.

**Whoever wrote it is told,** in both apps, with the reason and whatever the moderator chose to say to them. They are never told who reported it, who decided, or what moderators
noted for each other, and in the alumni app not the reasons either, because members write those in their own words. They can ask once for a second look, which waits at the top of the
moderators' list and is answered either way. `packages/core/src/moderation/hidings.ts` has all of it. Each app says what it can hide with a `Hideable`, and in the student app something new
to hide needs `written` in `REPORT_TARGETS`.

### When the connection drops

`packages/ui/src/client/connection.ts` knows whether the server can be reached, and one line at the bottom of either app says when it cannot. What was on
screen stays. Reads are asked for again after 2, 5, 15, 30 and then every 60 seconds, and at once when the phone says it is back. A page opened with no
connection shows an offline page at its own address, which opens the real one by itself.

### Pictures

`PicturePick` in `packages/ui` cuts a photo to a small square in the browser, about 40 KB, and sends it by the same way as other files
(`packages/core/src/uploads`). The address that is kept is always one we made. The picture before it is deleted.

### Splitting a cost

`lib/splits/service.ts` has all of it. Whoever took a place can give it back and whoever proposed it can call it off, and the others are told. Once every place is taken, the people in it can message each other to settle up. No money passes through the app. A split can be reported like a post, and a moderator can take it down.

### Making another page look like the rest

- A list of like things is `Rows` and `Row` (`apps/student/src/components/rows`), with a `Figure` or a button at the end.
- What is seldom done to a card goes behind three dots: `Menu` in `packages/ui`.
- Something worth knowing once is an `Explain`. A `Banner` is for what must be read before acting.
- What a page asked for and did not get is a `LoadProblem`. It offers to try again when that could help, and `useApiQuery` tries again by itself.
  Say that something does not exist only when the server said so, never because it could not be reached.
  `silences` in `packages/core/src/testing/nothing-comes.ts` holds every page of both apps to it: each is opened while nothing it asks for comes, and has to say so.
- Words someone may leave half-written use `useDraft`, and are there when they come back. Signing out forgets them.
- A page is one file until a part of it can stand alone. Its cards, forms and types then sit beside it in the same folder.
- A button with no form around it uses `useButtonAction`, so that a failure is said and not swallowed.
- A `Dialog` asks before it throws away more than a few words, whether it is left with Escape, the cross, a press
  beside it, or Back on an Android phone. Anything else that lies over the page uses `useWayOut` for the same.
  A form's way out says "Cancel". A yes-or-no question's says "Never mind", or what staying means.
- One file to choose is a `FilePick`, and first things to do are a `Checklist`. Both are in `packages/ui`.
- An empty page hides its filters until there is something to filter. When a filter is what emptied it, the page says that nothing matches, not that nothing is there.
- Names of pages, buttons and labels have one capital letter, at the start. A page's heading is its name in the menu.

## 7. Security model

- **Campus isolation.** Every query is filtered by the caller's campus, except posts their authors wrote
  for everyone (`lib/feed/access.ts`). A reader at another college gets the author's name, picture, course
  and college, and nothing else of theirs opens. This is
  application code, so it is tested from outside: `apps/student/e2e/isolation.spec.ts` signs in as
  another campus, reads every endpoint looking for this campus's people, and tries to
  reach this campus's records by id. **Add every new read endpoint to its list.** In both
  apps `e2e/routes.spec.ts` finds every API address from the folders and checks that it
  refuses strangers, and staff addresses refuse members. A new address meant for people who
  are not signed in has to be named there. In the alumni app it also tries one college's
  ids at every address that reads by id, as another college.
- **Blocking** (`packages/core/src/safety/blocks.ts`) works both ways, in both apps: neither sees the other's posts,
  replies, slots, openings or page, and neither can write, book or ask. The one who is blocked gets the same
  answer as if there were nothing there. Staff and moderators can still reach people. It does not cover group
  spaces: study rooms, group practice, standings, chapters and guest lists. A new way for two people to meet
  should ask `areApart` or `apartFrom`.
- **Reports about posts** go to the moderators of the college the post came from, whoever reports it. When
  three different people have reported a post or a reply it is put out of sight until a moderator decides,
  and once one has let it stand it stays.
- **Nothing goes to the AI before a yes.** `modelFor` in `apps/student/src/lib/ai.ts` is the only way to a model,
  and it checks. Yes and no are both on record. The AI is told a field, course, year and college, never a name.
- **Two colleges, one person.** Each request acts as one membership, chosen among the
  person's own. Colleagues at one college are never shown that someone belongs to another.
- **Operators** are named from the command line only, and `/platform` always needs two-step
  verification. What they do to a college appears in that college's audit log.
- **Authority comes from the database, not the token.** The session token proves who
  you are; your role, suspension and campus are read fresh on every request.
- **Two-step verification** (authenticator app + 10 recovery codes). Required for
  admins, the alumni office and moderators: their routes need a code entered in this session within 12
  hours. The grant is stored server-side against the session's id, so it cannot be
  forged from the browser. Secrets are encrypted at rest; codes work once.
- **Sessions.** 30-day signed tokens. "Sign out everywhere", a password change, or a
  suspension refuses every older token at once.
- **Sign-in.** Rate-limited per account and per IP; one error message for wrong email or password (no
  account probing); email confirmation when Resend is set; SSO only for verified
  emails on campus-bound domains.
- **Headers.** Strict Content Security Policy, HSTS over HTTPS, frame and referrer
  policies (`next.config.ts`).
- **Whether people come back** is worked out from three dates on a profile: the first, second
  and latest day they came. Nothing about what they did. Insights shows only counts.
- **Reporting a problem.** `SECURITY.md`, and `/.well-known/security.txt` once `SUPPORT_EMAIL` is set.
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
- **Hidden details.** An email, phone or employer someone hides is left out on the server,
  for members and staff alike, and cannot be found by searching for it. The alumni office
  still sees whatever the college itself uploaded.
- **What students see of alumni** is the offer the alum wrote for them, with name, photo,
  programme and batch. Never an email, phone or anything from the alumni profile.
- **The CV studio** is read by its owner alone. Sending a version prints a copy for that one
  request, which the alum can open while it is open, and which is deleted when it ends. What goes to
  the AI has no name or contact details.
- **Marks after a practice** come without names, all at once, and without saying who finished when.
  A moderator sees who wrote a note that is reported.
- **Figures about students** never show fewer than five people: small groups are merged, nothing
  is said about groups under ten, small numbers are given in words, and a second figure is held back when the first could be worked out
  from it. Readiness is worked out once a day, so watching it change tells nobody anything.
- **CVs.** PDFs only, checked by content. Readable by the student, and by the one alum they sent
  it to while that request is open. Always a download, and never cached.
- **Calendars.** Tokens are encrypted with `DATA_ENCRYPTION_KEY` and never sent to a browser. We
  read when someone is busy, not what they are doing. The way back from Google works only in the
  browser that left, signed in as the same person. Disconnecting deletes the token, and hands
  Google's permission back; Microsoft's is removed by the person in their account.
- **Payments.** We never see card details. Only `/pay/…` may load Razorpay's form; every other page
  keeps the strict policy. A webhook must be signed with that college's own secret, and even then we
  look up what was paid. Refunds need the alumni office's two-step code, a reason, and go in the log.
- **Razorpay keys** are sealed with `DATA_ENCRYPTION_KEY`. Nobody can read a secret back.
- **Donors' tax numbers** are sealed the same way, never sent back to a browser, and shown by their last
  four characters, on receipts too. They are opened for two things: the yearly statement, and the donor's
  own copy of their data. Each download of the statement is in the log. Aadhaar is never asked for.
- **Who gave** is shown only for those who say yes, under the name on their account, and never with an
  amount. A batch's figures appear once five of it have given.
- **Regular gifts** are stopped at the bank before we say they are stopped. An account is not deleted while
  its owner's bank could still be charged.
- **A college on hold** loses nothing and nobody: it cannot add members, email in bulk, upload or use AI.
- **Tickets and cards** are signed codes, not guessable and not stored, so a copy of the database
  does not contain them. Checking a card shows a name, year, college and whether it is in date.
- **On the phone.** Tickets, cards and door lists are kept for use without a signal, and removed at
  sign-out. A door list is removed a day after its event.
- **Joining.** Only opening a link sent to the address on the college's list proves who
  someone is. Matching details help a person decide and never let anyone in alone. The join
  page gives the same answer whether or not someone is on the list. Someone who got in on
  batchmates' word cannot vouch for others.
- **Uploaded lists** are read in the browser; the server takes only plain rows, a thousand at
  a time, and checks each. Cells that a spreadsheet would run as a formula are disarmed on
  the way out.
- **Bulk email** reaches people who agreed to it, or, for invitations, people on the list who
  have not joined. Everyone gets an unsubscribe link, and at most four emails in 30 days.
- **Supply chain.** CI fails on a high-severity advisory in production
  dependencies; Dependabot opens grouped weekly updates; CodeQL scans each pull
  request and weekly.

## 8. Operating it

**Routine**

| When | Do |
| --- | --- |
| Before showing the app to a college | `npm run demo` ([`DEMO.md`](DEMO.md)) |
| Every deploy with schema changes | `npm run db:migrate && npm run db:indexes` |
| Weekly | Merge Dependabot updates after CI passes, and never one that fails. New major versions of TypeScript and ESLint are not offered until Next.js accepts them (`.github/dependabot.yml`); glance at Sentry and Engagement |
| Each new college | `/platform` → **Add a college**, then **Invite** its first admin. If `ALLOWED_EMAIL_DOMAINS` is set, add its domain there too |
| Before the first college, then quarterly | Restore a backup and check it: below |
| Before the first college, and before a much bigger one | Load test on staging: below |

**Restoring a backup, and proving it works**

1. In Atlas, open the cluster's **Backup** page and restore a snapshot to a **different** cluster.
   Never over the live one. Nothing else should write to that cluster meanwhile.
2. On your machine, with `MONGODB_URI` and `DATA_ENCRYPTION_KEY` as they are live, run:
   ```bash
   RESTORED_MONGODB_URI="mongodb+srv://…the restored copy…" npm run db:check-restore
   ```
   It only reads. It says how old the copy is, and checks that nothing is missing, that indexes
   are there, that people still belong to colleges, and that sealed secrets still open.
3. Write down how long the restore took: that is how long a bad day lasts. Delete the copy, which
   holds real people's data.

If the live database is gone, add `-- --alone`. If there are no indexes, run `npm run db:indexes` on
the copy, then point `MONGODB_URI` in Vercel at it.

**Load test, on staging**

Ask Vercel first: load tests without notice can break their terms. Never aim it at production.

1. Set `MONGODB_URI`, `AUTH_SECRET` and `DATA_ENCRYPTION_KEY` as they are on **staging** (the office's
   two-step code is sealed with the key), and choose a `LOAD_PASSWORD`. Keep the same window for step 2:
   ```bash
   npm run seed:volume
   ```
   This adds "Load Test College" with 20,000 invented alumni. Atlas's free and Flex clusters cap how
   many operations they do a second, so use the size you plan to run live.
2. Run it for each app:
   ```bash
   LOAD_URL=https://staging.example.com npm run load-test
   ```
   ```bash
   LOAD_APP=alumni LOAD_URL=https://alumni-staging.example.com npm run load-test
   ```
   It fails if anything returns errors or is slower than 800 ms for one request in a hundred.
3. Clean up:
   ```bash
   npm run seed:volume -- --remove
   ```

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
| A mentor is getting too many requests | They lower the monthly limit, or switch it off, under Help → **Your offer** |
| The college wants CVs its own way | Placement office: **CV studio** → **College format**. Sections, their names, length and rules |
| Someone wrote something cruel after a practice | They press the flag beside the note. It arrives in **Moderation** with who wrote it |
| A practice is on at the wrong time | Whoever set it up: open it → **Change**. Everyone who joined is told |
| A referral opening should not be there | Alumni office → Overview → **Take down**. It goes in the log |
| Sessions stopped reaching someone's calendar | Their calendar card says so and offers **Reconnect**. Usual after a password change |
| An alum's link does not work | Alumni app → Records → find them → copy a fresh link. If someone else has taken their place, the record says so |
| Someone paid and has no ticket | Office → Payments → **Check and export** → **Check**. It finds the payment and issues the ticket, or refunds it if the places have gone |
| A refund did not go through | Office → Payments shows why. Usually not enough balance in Razorpay: add money there, then press **Refund** again |
| Someone asks for their money back | Refund **here**, not in Razorpay's dashboard: one made there does not cancel the ticket or make a credit note |
| A college is changing its Razorpay account | Finish refunds first: payments taken by the old account can only be refunded there. Best done with no paid event on sale |
| Someone paid by cheque | Office → Memberships → **Give a membership**. For a gift: Office → Giving → Gifts → **Record a gift** |
| A donor wants a tax certificate | Office → Giving → **Tax statement**. The accountant files Form 113 by 31 May, and the tax portal makes the certificates |
| A donor gave a wrong PAN | Office → Giving → Gifts → **Tax details**. The receipt stays as issued; the statement uses the new one. If the year is already filed, the accountant files a correction |
| A donor wants a regular gift to stop | They press **Stop** under You → Giving. If it says the payment company is not answering, try again: nothing has been stopped yet |
| A college says it has paid | `/platform` → Billing → **It has arrived**, once your bank shows it. Enter any tax it kept back |
| A college needs the tax invoice before it pays | Same place → **Send tax invoice first** |
| A college needs more time | `/platform` → **Pilot**, and add weeks. Its limits come back within the hour |
| A college has an app its plan does not cover | Billing says so. Tell them, then `/platform` → **Edit** and switch it off |
| Tickets will not scan at the door | Find them by name on the same page. It works without a signal once the list is on that phone, so open it before leaving |
| A membership card is being passed around | The member: You → Membership → **Replace card** |
| A wrong list was imported | Alumni app → Import → open it → **Undo**. People who have joined since keep their accounts |
| A mailing says it is paused | It gives the reason: today's or this month's limit, or email not set up. It carries on by itself |
| Someone asks the college to delete their record | Leaving with "ask my college" marks the record; delete it under Records |
| "Used today's AI replies" | Resets at midnight campus time. `/admin` → AI usage shows the month; raise the limits in the environment |
| Colleges have grown enough for feeds of their own | `/platform` → **One feed for every college**, off. For one college: **Edit** → **Student feed** |
| Someone picked the wrong course or year | Admin → People → **⋯** → **Correct their course**. They cannot change it themselves after setup, because it decides who may host |
| A post has vanished | Three people reported it. Moderation shows it, and **Dismiss** brings it back |
| A college must stop using it for now | `/platform` → **Pause**. Nobody there gets in; nothing is deleted |
| A college reaches a limit | `/platform` → **Edit** → **Limits** |
| Is a college's trial working? | `/platform` → **Pilot**. Agree the goals with the college before it starts |
| Alumni are not answering students | They get one reminder after three days. Office → Insights shows how many have waited a week |
| The college's staff are stuck | Office → **Guide** |
| People's data may have leaked | Stop it first: **Pause** the college, or take the site offline. Keep the host's logs, delete nothing, and call the lawyer the same hour. The legal time limits are short |
| The weekly digest did not go out | `/platform` → Background work: read the error, then **Try again**. It carries on from where it stopped |
| Reminders not arriving | Check the GitHub "Reminders" workflow runs and its secrets; call `/api/cron/reminders` with `Authorization: Bearer <CRON_SECRET>` and read the JSON counts; check Resend's log |
| "Too many attempts" at sign-in | Ten tries per account per 15 min, or 150 from one network. Waits out; with several servers, set the Upstash keys |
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
npm run build:alumni && npm run test:e2e:alumni
```

```bash
npm run test:e2e:both     # both apps at once; build both first
```

```bash
npm run test:import -- http://localhost:3001   # 50,000 rows, on a freshly seeded database
```

```bash
npm run seed:volume && npm run load-test    # against a running build; LOAD_APP=alumni for the other
```

GitHub Actions on every push: **verify** (audit, typecheck, lint, all tests, a migration
rehearsal, a backup restored and checked), **e2e** for each app (migrations, build, Playwright on desktop and phone),
**e2e-both** (both apps on one database, with a stand-in calendar), and
**image** (builds and starts the Docker image of each app). Plus CodeQL, an
hourly reminders job, and Dependabot.

`access.spec.ts` in each app goes through every page, found from the folders, and fails on anything that
keeps out people who use a keyboard, a screen reader, large text or the dark theme. A page that needs an id
in its address has to be given one there.

`scale.spec.ts` in each app has the database take notes while every address is read, and fails on a read that
went through a whole collection because no index served it. With a handful of test rows nobody would notice, and
with a real college's everybody would. A new address goes in `apps/student/e2e/reads.ts`, which the campus
isolation test reads too.

The server the tests use has long been awake. `firstVisit` in `packages/core/src/testing/cold-start.ts` asks a
page of one that has just started, as after a quiet night on hosting that sleeps: use it for any page that
strangers land on first.

E2E tips: tests reuse sessions saved by `apps/student/e2e/global-setup.ts` rather than signing in
each time; against a long-running local server, restart it between runs or the
(correct) sign-in rate limit will trip.

## 10. Known limits and what is not built

- **The student app's name,** "Antisocial", is a working one, now that it is not only for one degree. It is
  set in one place, `APPS` in `packages/core/src/apps.ts`. The logo is in `components/brand/Logo.tsx`.
- **Practice cases for medicine and law, and the first flashcards and the lessons for every field,** were written from
  settled, textbook ground with invented people and facts. A teacher of each should read them before
  students rely on them.
- **With one feed for every college, students read strangers.** Reports and blocking are ready for that,
  but someone has to answer the reports: name a moderator at each college before it joins.
- **Only the student app has fields.** Its shared pages (jobs, whispers, costs) are the same for everyone.

- **The alumni app's** name, "Alumni Network", is a placeholder.
- **Accessibility** is checked by machine, which finds perhaps half of what matters. Someone who uses a
  screen reader every day should go through both apps before a college with a policy asks.
- **Hindi** covers the way in to the alumni app, is off, and has not been checked by a native reader (§4g). Emails,
  the terms and the privacy notice are in English. India's data protection law lets people ask for a notice in
  their own language: ask the lawyer what that means for you.
- **A flagged AI answer** goes to the college's moderators, who cannot change the AI. Look at them too.
- **Donations have not been seen by an accountant or the real Razorpay.** See §4d. Subscriptions least of all:
  the stand-in follows Razorpay's published SDK, and the real thing has more moods.
- **Only members can give online.** Parents, companies and friends give by cheque or transfer, which staff
  record. There is no public donation page.
- **The tax statement is rows to copy** into the tax department's own template, not a file to upload. The
  template could not be opened from here. Whether several gifts from one donor go on one line, as they do
  now, is for the accountant to confirm.
- **Certificates (Form 114)** come from the tax portal. Staff send them on; the app does not.
- **A college changes plans** mid-year by writing to you. There is no part refund worked out for it.
- **Payments have not met the real Razorpay.** See §4c. Settlements and disputes (chargebacks) are
  handled in Razorpay's own dashboard.
- **GST.** Rates, SAC codes and the invoice layout need an accountant's yes. There is no e-invoicing
  (IRN), which large sellers must use.
- **Memberships and college plans do not renew themselves.** People are reminded and pay again.
- **Event times are in the app's own time zone** (`APP_TIME_ZONE`), including chapters abroad.
- **Photos** can be saved or screenshotted by anyone who can see them.
- **Alumni limits on the pilot plan:** 5,000 members, 100,000 records, 20,000 bulk emails a
  month. Raise them per college on `/platform`.
- **The directory can be copied slowly.** A member can read about 2,900 people in ten
  minutes, minus what those people hide. That is slowed down, not prevented.
- **Alumni privacy and terms pages** are drafts and need a lawyer.
- **CVs print Latin letters and ₹,** not Devanagari or other scripts. The checker says so.
- **The job comparison** looks for words, not ability. It says what an advert leans on and the CV lacks.
- **Group practice** has no video of its own: people meet in a room, or paste a meeting link.
- **Nobody's age is asked.** Some undergraduates are under 18, and the law treats them differently.
  Ask the lawyer before a general college's students join.
- **Sign-ins and page views are not logged,** only what staff do. The lawyer may say they must be.
- **The activity log, invoices and the do-not-email list are kept for ever.** Decide how long with
  the lawyer.
- **AI practice** sends what students type to Google. Use a paid Gemini plan, and read its terms:
  on a free one Google may use it.
- **Years move on by themselves each July,** in the daily job, until the last one. People who have finished
  stay in their last year until the college makes them alumni. A year repeated, or a break, needs an admin
  to correct it (Admin → People → **⋯** → **Correct their course**).
- **Points and karma belong to the person,** not to each college. Someone at two colleges has
  one total, and their activity counts in both colleges' engagement figures.
- **The member limit is checked, not reserved.** Two people joining in the same instant can
  both take the last place.
- **Push on iPhone** needs the app added to the Home Screen first; that is Apple's rule.
- **SAML and SCIM.** SSO is Google and Microsoft (OIDC). A SAML-only institute needs an
  OIDC bridge; accounts are created at first sign-in, not pushed from a directory.
- **Meeting links** are made only in a connected Google or Microsoft calendar. Everyone else pastes
  a standing room link.
- **Calendars go one way.** We put sessions in, and check for busy times when someone books.
  Deleting or moving an entry in Google or Outlook does not cancel or move the session.
- **Openings go up unchecked.** The alumni office can take one down afterwards.
- **Uploaded files are not scanned for viruses.** Only the type and size are checked.
- **Rate limits** that stop guessing, unwanted email and AI bills are counted in the database, across every
  server. The rest only slow down one busy person, and each server counts them alone unless the Upstash keys are set.
- **Auth.js is a beta release** (pinned exactly). Upgrade deliberately, with the E2E
  suite.
- **Not externally verified:** no penetration test, no production load test, no real
  users yet.

## 11. Recommended next steps

The software is ready for a pilot. What is left before real people join needs the owner:

1. **Set it up:** staging and live copies (§4, §4a), a paid Atlas database with backups, email on
   your own domain, `SUPPORT_EMAIL`, and every "Set in production" variable.
2. **Prove it there:** restore a backup and run the load test (§8). Try payments (§4c), uploads
   and push on real accounts and phones.
3. **Lawyer:** the privacy notices, the consent wording, an agreement with each college, under-18s,
   and what to do if data leaks.
4. **Outside security test,** then fix and retest.
5. **Pilot two colleges,** one with a single field and one with many, free, for about eight weeks. Set the
   goals under `/platform` → **Pilot** first.
6. **Then decide.** If people join but do not come back, fix that before building more. If they do, set
   prices and start charging (§4e).

## 12. Accounts the owner holds

Everything external is in the owner's name; nothing is hard-coded to a personal
account.

| Service | Used for | Where it is set |
| --- | --- | --- |
| GitHub | Code, CI, reminders schedule, Dependabot, CodeQL | Repository settings and Actions secrets |
| Vercel | Hosting (one project per app, plus staging), daily crons | Project → Environment Variables |
| MongoDB Atlas | Database, backups | Connection string in `MONGODB_URI` |
| Resend | Email | `RESEND_API_KEY`, verified domain |
| Sentry | Error tracking | DSNs, auth token |
| Google Cloud / Microsoft Entra | SSO and calendars (optional) | OAuth client ids and secrets |
| Google AI Studio | Gemini (optional) | `GOOGLE_GENERATIVE_AI_API_KEY` |
| Razorpay | Tickets, memberships and gifts | Each college's own account, connected in the alumni app |
| Razorpay | Colleges paying for the platform | Your own account, on `/platform` → Billing |
| Cloudinary, Pusher, Upstash, PostHog | Uploads, realtime, shared rate limits, analytics (optional) | Their keys |

Store `AUTH_SECRET`, `DATA_ENCRYPTION_KEY` and `VAPID_PRIVATE_KEY` in a password manager as well as in
Vercel: losing `DATA_ENCRYPTION_KEY` turns off everyone's two-step verification, disconnects every payment
account, and makes donors' tax numbers unreadable, which a college needs for its yearly statement.
