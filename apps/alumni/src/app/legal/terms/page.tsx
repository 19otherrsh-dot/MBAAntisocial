import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Terms' };

export default function TermsPage() {
  return (
    <>
      <h1>Terms</h1>
      <p className="muted">What you agree to when you join.</p>
      <h2>Who this is for</h2>
      <p>Alumni and staff of the colleges that run it. Join as yourself, with details that are true. Vouch for someone only if you know them.</p>
      <h2>Using what you find here</h2>
      <ul>
        <li>People share their details so that alumni can reach each other. Use them for that.</li>
        <li>Do not copy the directory, build lists from it, pass it on, or use it to sell things.</li>
        <li>Keep what is posted to a batch or a chapter within it.</li>
      </ul>
      <h2>What you post</h2>
      <ul>
        <li>It stays yours. You let us show it to the audience you choose.</li>
        <li>Nothing abusive, misleading, unlawful, or that belongs to someone else.</li>
        <li>The alumni office may hide a post that breaks these terms.</li>
      </ul>
      <h2>Giving</h2>
      <p>A gift is to your college, not to us, and goes straight into its account. The college decides how it is spent, within what the appeal says, and whether one can be sent back. A promise to give is a promise, not a debt: you can stop at any time.</p>
      <h2>Your account</h2>
      <p>Keep your password to yourself. Your college may suspend an account that breaks these terms or does not belong to one of its alumni. You can leave at any time, and take a copy of your data with you.</p>
      <h2>What we do not promise</h2>
      <p>We do not check every job, offer or claim that members post. Use your own judgement before acting on one.</p>
    </>
  );
}
