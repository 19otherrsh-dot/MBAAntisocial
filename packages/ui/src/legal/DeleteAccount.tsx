import { connection } from 'next/server';
import { env } from '@campus/core/env';

interface DeleteAccountProps {
  app: string;
  /** Where the button is, e.g. "Profile, then Your data". */
  where: string;
  goes: readonly string[];
  /** What is kept, and why. */
  stays: readonly string[];
}

/** How to leave, for anyone, signed in or not. App stores ask for a page like this and link to it. */
export default async function DeleteAccount({ app, where, goes, stays }: DeleteAccountProps) {
  await connection();
  return (
    <>
      <h1>Delete your account</h1>
      <p className="muted">How to delete your {app} account, what goes with it, and what is kept.</p>

      <h2>In the app</h2>
      <ol>
        <li>Sign in and open <strong>{where}</strong>.</li>
        <li>Choose <strong>Delete account</strong>.</li>
        <li>Enter your password and type DELETE. If you have only ever signed in with Google or Microsoft, first set a password with <strong>Forgot password?</strong> on the sign-in page.</li>
      </ol>
      <p>It happens at once and cannot be undone. One account covers every college and both apps, so deleting it removes you from all of them. You can download a copy of everything first, in the same place.</p>

      <h2>If you cannot sign in</h2>
      <p>
        {env.SUPPORT_EMAIL
          ? <>Write to <a href={`mailto:${env.SUPPORT_EMAIL}?subject=Delete%20my%20account`}>{env.SUPPORT_EMAIL}</a> from the address on the account, and say that you want it deleted. We will reply to that address to check it is you.</>
          : <>Set a new password from the sign-in page, then follow the steps above. If you no longer have that email address, ask your college’s office to write to us for you.</>}
      </p>

      <h2>What is deleted</h2>
      <ul>{goes.map((item) => <li key={item}>{item}</li>)}</ul>

      <h2>What is kept</h2>
      <ul>{stays.map((item) => <li key={item}>{item}</li>)}</ul>
    </>
  );
}
