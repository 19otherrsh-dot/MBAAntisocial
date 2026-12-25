# Setting up the staging site

A staging site is a private rehearsal copy on the internet, filled with invented people. Mistakes
there cost nothing. The backup check, the load test and the outside security test all need it.

You will create one database and two websites. Every step here was rehearsed on an empty database
with both apps built for staging; Atlas's and Vercel's own screens may have changed a little.

**You need:** this project on your PC ([INSTALL.md](INSTALL.md)), a password manager, and accounts at
[GitHub](https://github.com), [MongoDB Atlas](https://cloud.mongodb.com) and [Vercel](https://vercel.com).

**Never paste a password or key into a chat, an email or a GitHub page.** Keep them in the password manager.

| Costs | To start | Later |
| --- | --- | --- |
| Database | Free | A paid cluster, before the backup check: free ones have no backups |
| Website | Free, for a first look | Vercel's free plan is for personal, non-commercial use, and does not allow security testing. Move to Pro before a tester or a college uses it |

---

## 1. The database

1. In Atlas, create a project called `MBAAntisocial staging`.
2. **Create** a cluster: **Free**, on AWS, in **Mumbai (ap-south-1)**. If Mumbai is not offered, pick
   Singapore, and see [the note on regions](#if-something-goes-wrong).
3. Atlas asks for a database user. Name it `staging`, choose **Autogenerate Secure Password**, and save
   the password in your password manager.
4. Under **Network Access** (or **IP Access List**), add `0.0.0.0/0`, "allow access from anywhere".
   Vercel has no fixed address, so the long password is what protects it.
5. Press **Connect** → **Drivers** and copy the connection string. Change it in two places: put the
   password in, and add `mba-staging` before the question mark:

   ```
   mongodb+srv://staging:THE-PASSWORD@cluster0.abcde.mongodb.net/mba-staging?retryWrites=true&w=majority
   ```

   Save the result in the password manager as **Staging database address**.

## 2. Fill it, from your PC

Open PowerShell in the project folder. First get the latest version:

```powershell
git switch main
```

```powershell
git pull
```

```powershell
npm ci
```

Point this window at staging. Keep the single quotes:

```powershell
$env:MONGODB_URI = 'YOUR STAGING DATABASE ADDRESS'
```

These two go in as they are. They keep any settings already on your PC from sending the data somewhere else:

```powershell
$env:MONGODB_DB_NAME = 'mba-staging'
```

```powershell
$env:AUTH_SECRET = 'only-for-this-window-and-used-nowhere-else'
```

Choose a password for the invented people, 12 characters or more, and save it. The usual demo password
is public, so the next steps refuse to use it here:

```powershell
$env:SEED_PASSWORD = 'YOUR STAGING DEMO PASSWORD'
```

Then, one at a time:

```powershell
npm run db:migrate
```

```powershell
npm run db:indexes
```

```powershell
npm run seed
```

```powershell
npm run platform:grant -- devansh@iima.ac.in
```

The last one should say "Devansh Shah now runs the platform". **Close this window**, so that nothing you
do later reaches staging by accident.

## 3. The settings

Make three different secrets by running this three times, and save each one:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Fill this in, in a note you do not share. Both websites use it:

```
MONGODB_URI=your staging database address
AUTH_SECRET=first secret
DATA_ENCRYPTION_KEY=second secret
CRON_SECRET=third secret
APP_ENV=staging
STUDENT_APP_URL=https://YOURNAME-staging-student.vercel.app
ALUMNI_APP_URL=https://YOURNAME-staging-alumni.vercel.app
APP_URL=https://YOURNAME-staging-student.vercel.app
STAGING_EMAIL_ALLOW=your own email address
ALLOWED_EMAIL_DOMAINS=A-WORD-ONLY-YOU-KNOW.invalid
APP_TIME_ZONE=Asia/Kolkata
LANGUAGES=en,hi
```

`YOURNAME` is anything unusual, such as `mbaas`. `STAGING_EMAIL_ALLOW` means that nobody but you can
ever be emailed from here.

**`ALLOWED_EMAIL_DOMAINS` is what keeps strangers out,** because addresses are not confirmed until email is set
up. Make up a word of your own, with `.invalid` after it, and tell nobody: this guide can be read by anyone. The
invented people are not affected.

`LANGUAGES=en,hi` shows a choice of Hindi on the alumni site's way in, so that whoever checks the Hindi can see it in
place. Leave it out on the live site until they have.

## 4. The student website

1. In Vercel, sign in with GitHub. **Add New** → **Project**, and import `MBAAntisocial`. If it is not
   listed, let Vercel see that repository when it asks.
2. **Project name:** `YOURNAME-staging-student`, the same as in the settings.
3. **Root Directory:** press **Edit** and choose `apps/student`. The build fails without this.
4. **Environment Variables:** paste the whole note into the first box. Vercel splits it into lines.
5. Press **Deploy**.
6. Open the project and look at its address. If Vercel gave it a different one, correct
   `STUDENT_APP_URL` and `APP_URL` in your note and under **Settings** → **Environment Variables**.

## 5. The alumni website

The same again, as a second project from the same repository, with three differences:

- **Project name:** `YOURNAME-staging-alumni`
- **Root Directory:** `apps/alumni`
- **`APP_URL`:** the alumni address. `STUDENT_APP_URL` and `ALUMNI_APP_URL` stay as they are

If any address changed, correct it in **both** projects. Then in each one: **Deployments** → the newest →
**…** → **Redeploy**. Settings only take effect on a new deployment.

## 6. Check it

- [ ] `https://…-staging-student.vercel.app/api/health` says `"db":"ok"`. So does the alumni one
- [ ] Every page says **Staging** at the top
- [ ] Student site: `sneha@iima.ac.in` gets in with your staging demo password
- [ ] Student site: `seedpassword123` does **not** work
- [ ] Student site: signing up as `someone@example.com` is refused
- [ ] Student site: `imran@demo.example` sees moots and chambers, and `farah@demo.example` sees hackathons and companies.
      Both use the same password, and both see the same feed
- [ ] Student site: `devansh@iima.ac.in` opens `/platform`, sets up two-step verification, and sees the colleges
- [ ] Alumni site: `nandini@example.com` sees the news
- [ ] Alumni site: `alumni@iima.ac.in` opens **Office**, sets up two-step verification, and sees **Insights**
- [ ] Alumni site: the sign-in page offers हिन्दी
- [ ] Both open on your phone, and **Add to Home Screen** works

Two-step verification needs an authenticator app, such as Google Authenticator, on your phone. Set it up
for `admin@iima.ac.in` and `alumni@iimb.ac.in` as well.

## 7. From now on

- Every change that reaches `main` on GitHub updates both websites by itself.
- When a release adds database changes, repeat `db:migrate` and `db:indexes` from step 2, before it goes live.
- `npm run seed` with the settings from step 2 puts the invented people back as they were.
  Run `npm run platform:grant -- devansh@iima.ac.in` after it, and set up two-step verification again for the staff
  accounts, because it makes everyone afresh.
- **Never put real people's details here** except for a planned rehearsal with a restored backup, and
  delete them afterwards.

What to add next, in this order. Each is described in [HANDOFF.md](HANDOFF.md):

1. **Resend**, for email (section 4)
2. **Cloudinary**, for photos and files, and **Razorpay** in test mode (sections 4c, 4d and 4e)
3. **Push notifications**, on a real phone (section 5, `VAPID_…`)
4. A **paid database**, then the backup check, then the load test (section 8)
5. **Vercel Pro**, then the outside security test

## If something goes wrong

| What you see | What to do |
| --- | --- |
| PowerShell says running scripts is disabled | Run `Set-ExecutionPolicy -Scope Process Bypass` in that window, then try again |
| `git pull` or `git switch` refuses because of local changes | Stop there. Do not force it: those may be changes you want |
| `bad auth` or `Authentication failed` | The password in the address is wrong. Reset it in Atlas → Database Access |
| It waits a long time and then says it cannot reach a server | Step 1.4 is missing, or your network blocks MongoDB. Try a phone hotspot |
| `querySrv ENOTFOUND` | The address has a typing mistake, or a space at either end |
| "Set SEED_PASSWORD to one of your own first" | Do the `SEED_PASSWORD` step, in the same window |
| Vercel: "Root Directory does not exist" | It is building an old version. `main` needs the finished work, and Root Directory must be `apps/student` or `apps/alumni` |
| Vercel: "Deployment Blocked", about the commit author | The free plan only builds a **private** repository from changes its owner made, and Claude's changes are not. Keep the repository public until you move to Pro, or move first |
| Vercel: "Invalid environment configuration" | The build log names the setting. Fix it under Settings → Environment Variables, and redeploy |
| The home page opens, and every button leads to an error | Open `/api/health` on the site. It says what is wrong with the database, and what to do. Usually it is step 1.4: Atlas lets only your own PC in until you add `0.0.0.0/0` |
| `/api/health` says `unreachable` | Do what it says under `fix`. After changing a setting in Vercel, redeploy |
| No **Staging** label | `APP_ENV=staging` was missing when it was built. Add it and redeploy |
| Links go to the wrong site | `STUDENT_APP_URL`, `ALUMNI_APP_URL` or `APP_URL` is wrong. Fix both projects and redeploy |
| **The database is not in Mumbai** | The websites run in Mumbai, set by `regions` in `apps/*/vercel.json`. Pages are slow when the two are far apart, so change `bom1` to match: Singapore is `sin1` |
