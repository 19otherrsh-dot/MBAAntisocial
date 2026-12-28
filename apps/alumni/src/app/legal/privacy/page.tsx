import type { Metadata } from 'next';
import Link from 'next/link';
import { ReachUs } from '@campus/ui/legal/ReachUs';

export const metadata: Metadata = { title: 'Privacy' };

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy</h1>
      <p className="muted">What is stored, who can see it, and how to change or remove it.</p>

      <h2>Two different things are stored</h2>
      <ul>
        <li><strong>Your college’s list.</strong> Your college keeps a list of who graduated, and uploads it here. It can hold your name, batch, programme, roll number, email, phone, employer and city. The college decides what is in it and is responsible for it. Only its alumni office can see it here.</li>
        <li><strong>Your profile.</strong> When you join, you get a profile of your own. It starts with what the college had, and from then on it is yours to change. Changing it does not change the college’s list.</li>
      </ul>

      <h2>Who can see your profile</h2>
      <ul>
        <li><strong>Nobody, unless you say so.</strong> You are only in the directory if you agree to be.</li>
        <li><strong>Alumni and staff of your own college</strong> can then see your name, batch, programme, city, industry, skills and what you are happy to help with. Nothing is shown to another college.</li>
        <li><strong>You choose, one by one,</strong> whether your email, phone and employer are seen by all alumni, only your batch, or nobody. What is hidden cannot be searched for either.</li>
        <li><strong>Your posts</strong> are seen by the audience you choose: the college, your batch or a chapter. The alumni office can also read a post that someone reports. If it hides something of yours, you are told, and can ask once for a second look. What you write then is read by the office, and kept until you delete your account.</li>
      </ul>

      <h2>Whether people come back</h2>
      <p>With your profile we keep three dates: the first day you came, the next one, and the latest. Your college sees only totals, such as how many members came this month, so it can tell whether this is useful. We do not record which pages you open or how often.</p>

      <h2>If you help students</h2>
      <ul>
        <li><strong>Students see nothing of yours by default.</strong> If you take requests, students of your college see what you write under Help, with your name, photo, batch and programme. Your email and phone are never shown to them.</li>
        <li><strong>Sessions and programmes</strong> are between you and the student, including what each of you says about how it went. Students can see your average rating.</li>
        <li><strong>Openings you post</strong> are seen by students and the alumni office. You can read a student’s CV only while their request is open.</li>
        <li><strong>If you connect a calendar</strong>, we store permission to see when you are busy and to add sessions to it. We never read what is in it, and you can disconnect it at any time.</li>
      </ul>

      <h2>Events, payments and membership</h2>
      <ul>
        <li><strong>What you book</strong> is seen by whoever runs the event: the alumni office, or the lead of the chapter. That includes the names of guests you bring, so tell them. The list on a phone at the door is deleted a day after the event.</li>
        <li><strong>What you pay</strong> goes to your college’s own Razorpay account. Razorpay handles your card, UPI or bank details; we never see them. We keep what was paid, when, and the receipt.</li>
        <li><strong>Your membership card</strong> has a code. Anyone who scans it sees your name, year, college, member number and whether it is in date, and nothing else. You can replace the card at any time, which stops the old one working.</li>
        <li><strong>Photos</strong> from an event are seen by the people it was open to. If you are in one, you can have it taken down at once.</li>
        <li><strong>Tickets, cards and door lists</strong> are kept on your own phone so that they open without a signal. Signing out removes them.</li>
      </ul>

      <h2>If you give to your college</h2>
      <ul>
        <li><strong>The alumni office</strong> sees what you gave, when and to what. Nobody else does. Other alumni see your name on the list of people who gave only if you say so, and never the amount. You can come off the list at any time.</li>
        <li><strong>Your batch’s total</strong> is shown only once five of you have given, so that it does not give anyone away.</li>
        <li><strong>If you want a tax certificate</strong>, the law asks for your PAN or another number, and your address. We keep the number sealed. The office sees its last four characters. The whole number goes on one list, which your college sends to the income tax department each year, and every download of that list is recorded.</li>
        <li><strong>Whether you are an Indian citizen</strong> is asked because the law has foreign gifts go into a separate account. We never ask for Aadhaar.</li>
        <li><strong>If your bank sends a regular gift by itself</strong>, that is an agreement between you, your bank and Razorpay. You can stop it here, and deleting your account stops it first.</li>
      </ul>

      <h2>If you are not on the list</h2>
      <p>When you ask to join, your name, batch, programme and note are shown to members from your batch, who can say whether they know you. Your email and roll number are shown only to the alumni office.</p>

      <h2>Email</h2>
      <ul>
        <li>Your college may invite you to join, if it has your address. Every invitation has a link to stop them, and one to say it has the wrong person.</li>
        <li>News is sent only if you agreed to it, at most four a month.</li>
        <li>We note which emails were sent to you and whether they bounced. We do not track whether you opened them.</li>
        <li>Emails about your account, such as a password reset, are always sent.</li>
      </ul>

      <h2>Your rights</h2>
      <ul>
        <li><strong>See it.</strong> You, then Download my data, gives you a copy of everything stored about you.</li>
        <li><strong>Change your mind.</strong> Every choice you made can be changed under You, and a record is kept of what you agreed to and when.</li>
        <li><strong>Leave.</strong> You, then Delete account, removes your profile, posts, replies and photos. Bookings lose your name. Receipts and gifts are kept, with the details you gave for tax, because tax law makes your college keep them, but they are no longer linked to an account or shown to anyone but the office. You can also ask your college to delete its own record of you. <Link href="/legal/delete-account">What goes, what stays, and what to do if you cannot sign in</Link>.</li>
        <li><strong>Block someone.</strong> From their page, a post or a past session. You then see nothing of each other and cannot book or ask each other for anything. Only you know; the list is under You.</li>
      </ul>

      <h2>How long it is kept</h2>
      <ul>
        <li><strong>Your profile and what you post:</strong> until you delete them or leave.</li>
        <li><strong>Your college’s record of you:</strong> as long as the college keeps it. The rows of an uploaded file are cleared after 30 days.</li>
        <li><strong>A request to join:</strong> a year. <strong>Notifications:</strong> 90 days. <strong>Which emails were sent to you:</strong> 180 days.</li>
        <li><strong>The activity log:</strong> your college has a log of actions such as someone joining or a refund being made. It carries the name of the person at the time, and stays after an account is deleted, so that the college can show what was done.</li>
        <li><strong>What you agreed to:</strong> kept after you leave, but no longer linked to your name.</li>
        <li><strong>If you leave,</strong> your address stays on a list of people your college must not email again.</li>
      </ul>

      <h2>Services that handle data for us</h2>
      <ul>
        <li><strong>Database and web hosting</strong> store everything above.</li>
        <li><strong>Resend</strong> sends emails, and tells us which addresses do not work.</li>
        <li><strong>Razorpay</strong>, only if you pay for something. It is told your name, email and what you are buying.</li>
        <li><strong>Cloudinary</strong> stores event photos, and your own picture if you add one.</li>
        <li><strong>Google or Microsoft</strong>, only if you choose to sign in with them, or connect your calendar. A connected calendar receives your sessions: the time, the kind of session and the student’s name.</li>
        <li><strong>Sentry</strong>, if it is switched on, tells us when something breaks: the page and what failed. Not your name, your address, or what you typed.</li>
      </ul>
      <p>There is no advertising, no tracking by other companies, and nothing about you is sold.</p>

      <h2>Reaching a person</h2>
      <p>Your college’s alumni office is responsible for its list and can answer questions about it.</p>
      <ReachUs />
    </>
  );
}
