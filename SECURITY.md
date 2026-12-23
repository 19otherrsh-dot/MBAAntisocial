# Reporting a security problem

If you find a way to see or change something you should not be able to, please tell us before you tell anyone else.

- **On a live site:** write to the address in `/.well-known/security.txt` on that site, or at the end of its privacy page.
- **In the code:** open a private report under this repository’s **Security** tab, if it offers one. Please do not open a public issue.

Say what you did, what happened, and which address and account you used. Please leave out other people’s personal details.

Please do not:

- try it on a live college. Run your own copy with `npm run seed`, or ask for a test one
- open, copy, change or delete anything that belongs to someone else. Stop at the first sign that you could, and tell us
- send large amounts of traffic, or messages to real people

We will reply, tell you what we find, and say when it is fixed.

`HANDOFF.md` says how the parts that keep colleges apart work, and `apps/*/e2e/routes.spec.ts` lists every address each app answers.
