# Showing the app to a college

`Demo University` is a whole made-up college: 311 students across every field, 414 alumni who have joined, a placement
office, an alumni office, and three months of use behind them. It is there so that a college can be shown the app with
something in it, and so that nobody has to be shown another college's people.

It can live beside real colleges. It keeps to itself in both directions: its people never appear on anyone else's feed,
leaderboard or study rooms, and whoever is looking at the demo never sees a real student from anywhere. No bill is ever sent
to it. Its bulk emails go through every step on the screen and nothing leaves. Everyone in it has an address ending in
`@demo.example`, which nobody can own.

## Once

These are for PowerShell, in the project folder on your PC. The database needs `npm run db:migrate` and `npm run db:indexes` first,
as in [STAGING.md](STAGING.md).

1. Make a file that says where the demo goes:

   ```powershell
   notepad .env.demo
   ```

   Put these three lines in it, with your own values, and save. Keep the single quotes. The password is for everyone in the demo, and
   needs at least 12 characters. Git ignores this file, so it stays on your PC.

   ```
   MONGODB_URI='the address of the database your websites use'
   MONGODB_DB_NAME='mba-staging'
   DEMO_PASSWORD='choose-something-only-you-know'
   ```

2. Build the college. It says which database it is building in:

   ```powershell
   npm run demo
   ```

3. Three of the accounts below look after other people's, so they ask for two-step verification the first time: the college admin
   (under *Admin*), the alumni office (under *Office*) and Karthik (under *Moderation*). Set each up once, on your own phone.
   Building the demo again keeps it.

## Before each call

```powershell
npm run demo
```

Everything anyone did in the last call is gone, every date moves up to today, and whoever is signed in stays signed in. Your
two-step set-up, the college's web address, and a Razorpay **test** account connected to it are kept.

## Who to sign in as

All of them use your `DEMO_PASSWORD`.

| Who | Address | App | What they are for |
| --- | --- | --- | --- |
| Nikhil, second-year student | `nikhil@demo.example` | Student | The phone you pass round |
| Farah, fourth-year student | `farah@demo.example` | Student | The senior who runs mocks |
| Placement office | `placement@demo.example` | Student | The report, the season, writing lessons |
| College admin | `admin@demo.example` | Both | People, use, the audit log |
| Karthik, student moderator | `karthik@demo.example` | Student | Two reports waiting for a decision |
| Alumni office | `alumni@demo.example` | Alumni | The list, invitations, insights, giving |
| Meher, alum | `meher@demo.example` | Alumni | Students waiting for her answer |

Have a phone signed in as Nikhil, and a different browser, or browser profile, for each office.

## Fifteen minutes

**For anyone (four minutes, on the phone, as Nikhil).** Open the app. He has gone up in the league, and it says so. Press
*Continue*, then the next lesson on his path, and let them answer a question. Then *Today*: what is due, and who is coming to
campus. Then *Quests*, where the reward for his first mock is waiting to be collected.

**For a placement office (six minutes, on the laptop, as the placement office).**

1. *Campus report*: 35% of the batch is ready, up from 5% ten weeks ago. Only a third of juniors have sat a mock, and it says so.
   Point out that small groups are given in words: nobody can be picked out.
2. *Lessons*: the office wrote *Placement season here* itself. Under it, what students get wrong. Two of their own rules are at the
   top. That is something to act on this week.
3. *Season*: add a visit for the college you are talking to. It is on Nikhil's *Today* page when he next opens it.

**For an alumni office (six minutes, on the laptop, as the alumni office).**

1. *Office*: 1,241 people on the list, 414 of whom have joined, and three asking to be let in. Approve one: you are given the link
   it would have emailed. Open it on a phone to show what joining is like.
2. *Insights*: how many joined each month, how many came back, and whether students get an answer within a week.
3. *Email*: write to a batch and send it. It is counted, and a note says that nothing was really sent.
4. As Meher, on a phone, under *Help* and then *Referrals*: a student is waiting. Put them forward.

## Worth knowing

- **The figures are invented.** Say so. They show what the pages do, not what a college will get.
- **Names.** Every person and company is made up. The lessons, group topics and flashcards are the real ones.
- **Paying.** To show a ticket or a gift being paid for, connect Razorpay test keys as the alumni office, under *Money*, *Payments*.
  Never connect live keys here: once real money has been paid, the demo refuses to be built again.
- **AI.** The AI interviewer works if the site has a Gemini key, and spends from that key.
- **Shared files** all open one sample page.
- **Someone you invite with a real address** stays when the demo is built again. What they wrote goes. An admin can suspend them
  under *Admin*, *People*.

- **`npm run seed`** has a small Demo University of its own, for trying things out, and puts that in its place. Run `npm run demo`
  after it.

## Taking it away

```powershell
npm run demo -- --remove
```
