import Link from 'next/link';
import { ReachUs } from '@campus/ui/legal/ReachUs';
import styles from '../../(app)/app.module.css';

export const metadata = {
  title: 'Privacy',
};

export default function PrivacyPage() {
  return (
    <div className={styles.prose}>
      <h1 className={styles.pageTitle} style={{ fontSize: 'var(--t-2xl)' }}>
        Privacy
      </h1>

      <p className="muted">
        What is stored, who can see it, and what leaves the platform. Short, because there is not
        much to say.
      </p>

      <h2>What we store</h2>
      <ul>
        <li>Your name, institute email, campus, and what you study: field, course, department, batch, and year.</li>
        <li>What you post, upload, and book, plus the feedback you write and receive.</li>
        <li>Your points, karma, streak, and badges.</li>
        <li>How many times you used the AI features each month. Never what you typed there.</li>
        <li>What you ask alumni for: notes, goals, check-ins, referral requests, and up to three CVs you upload for them.</li>
        <li>What you write in the CV studio, the group practices you join, the marks you give and get, and how well you know each flashcard.</li>
        <li>Which lessons you have done, your best stars in each, and which questions you got wrong, so that they can come back.</li>
        <li>The hour you asked to be reminded of a lesson at, if you did.</li>
        <li>If you connect a calendar: permission to see when you are busy and to add your sessions. Never what is in it.</li>
        <li>If you ask us about the app for your college: what you wrote in the form, and our notes on the talk. It deletes itself a year after we last spoke, or six months after it is settled.</li>
        <li>If you turn on notifications for a device: an address your browser gives us to reach it.</li>
      </ul>

      <h2>Who can see what</h2>
      <ul>
        <li>
          <strong>Your campus.</strong> Resource uploads and published slots are visible to signed-in
          students at your institute, whatever they study, and to nobody else.
        </li>
        <li>
          <strong>Whoever you chose for each post.</strong> Your field at your campus, your whole campus,
          or everyone. Everyone means signed-in students at every college that shares the feed. They see
          your name, picture, course, year, and college with the post, and with any reply you write under
          a post like that. They cannot message you or open anything else of yours. The page always says
          who will read a post before you send it, and changing the feed later never shows an old post
          to more people than you chose.
        </li>
        <li>
          <strong>Reports.</strong> A report goes to the moderators at the college the post came from,
          with your name. The person who wrote it is not told who reported them. If something of yours
          is hidden, you are told and given the reason, and can ask once for a second look. What you
          write then is read by the moderators, and kept until you delete your account.
        </li>
        <li>
          <strong>What you post without your name.</strong> A course review never shows who wrote it, and
          an interview question does not if you ask for that. We still keep your name with it, so that
          you can take back a question and so that abuse can be acted on. An offer you report is
          different: nothing ties it to you, and your account only counts how many you have sent.
        </li>
        <li>
          <strong>Only you.</strong> Your pipeline, shortlists, and Black book. A company’s page mixes
          them in for you alone; nobody else can see that you are chasing it.
        </li>
        <li>
          <strong>Only the two of you.</strong> Session feedback and the note you write when booking
          are visible to the two people in that session and nobody else. The same goes for a mentoring
          programme.
        </li>
        <li>
          <strong>Your CV.</strong> Only you can open what you write in the CV studio. When you send a
          version with a referral request, a copy goes to that alum, and is deleted when the request is
          over. A job description you compare it with is not kept.
        </li>
        <li>
          <strong>Group practice.</strong> People you practised with see the marks and notes you gave
          them, all together and without your name. In a small group they may guess. If a note is
          reported, a moderator can see who wrote it.
        </li>
        <li>
          <strong>Flashcards.</strong> A deck you share carries your name. How anyone is doing with a
          deck is seen by nobody else.
        </li>
        <li>
          <strong>Lessons.</strong> Only you see which you have done, and how you did. Your college sees
          how many people have done a lesson and what share had each question right, once at least ten
          have, and never who.
        </li>
        <li>
          <strong>Your placement office</strong> sees how many students have a CV, have done a mock and
          so on, never who. Groups under five are not shown on their own.
        </li>
        <li>
          <strong>The alum you ask.</strong> For a referral, the alum who posted the job sees your name,
          batch, note, and the CV you chose, until that request is over. Other alumni do not see it.
        </li>
        <li>
          <strong>Nobody, unless you say so.</strong> You are not in the weekly league or on the
          standings until you join. Then your name, picture, course, XP, karma and streak are shown to
          people at your college, and on the karma and points boards to other colleges as well. Your
          email address is never shown to other students.
        </li>
      </ul>

      <h2>What we do not do</h2>
      <ul>
        <li>No advertising on the feed, and no selling anything about you to anyone.</li>
        <li>No third-party scripts, tracking cookies, or analytics pixels in your browser.</li>
        <li>
          No engagement ranking. The feed is chronological, so nothing is being optimised against
          your attention.
        </li>
      </ul>

      <h2>Services that process data for us</h2>
      <ul>
        <li><strong>Database and web hosting</strong> — store your account and activity, and run the site.</li>
        <li><strong>Cloudinary</strong> — stores files you upload as resources or profile pictures.</li>
        <li><strong>Resend</strong> — sends account emails (confirmation, password reset, digest).</li>
        <li>
          <strong>Google Calendar or Microsoft Outlook</strong>, only if you connect one — receives your
          sessions: the time, the kind of session, and the other person’s name.
        </li>
        <li>
          <strong>Razorpay</strong>, only when an administrator pays for their institute’s plan online — is told
          their name, email and what they are paying for. It handles the card or bank details; we never see them.
        </li>
        <li><strong>Pusher</strong> — delivers messages and notifications in real time.</li>
        <li>
          <strong>Google Gemini</strong>, only once you have said yes — writes the AI interviewer’s
          replies, resume feedback and CV advice from what you type or upload on those screens. We tell it
          your field, course, year, and college, and no name or contact details. A resume you upload has your own on it. We do not keep it. You can
          say no again under Profile, The AI. If you report an answer, your moderators see that answer.
        </li>
        <li>
          <strong>PostHog</strong>, where your institute has it switched on — counts which screens and
          features get used. Our server sends it a random code in place of you, plus your campus and
          role. No name, email, address, company, or anything you typed. You can turn this off in
          Profile → Help improve the app.
        </li>
        <li>
          <strong>Your browser’s maker</strong> (Google, Apple, Mozilla, or Microsoft) — carries
          notifications to devices you turned them on for. They are encrypted on the way, so the
          carrier cannot read them.
        </li>
        <li>
          <strong>Sentry</strong>, if it is switched on — tells us when something breaks: the page
          and what failed. Not your name, your email, or what you typed.
        </li>
      </ul>
      <p>Each processes data only to provide its part of the service.</p>

      <h2>Your rights</h2>
      <ul>
        <li>
          <strong>Download everything.</strong> Profile → Your data → Download my data gives you a
          copy of everything stored about you.
        </li>
        <li>
          <strong>Delete your account.</strong> Profile → Your data → Delete account removes your
          records. Interview questions you logged stay in the campus bank without your name.{' '}
          <Link href="/legal/delete-account">What goes, what stays, and what to do if you cannot sign in</Link>.
        </li>
        <li>
          <strong>Block someone.</strong> From a message, a post or a past session. You then see nothing
          of each other and cannot write to or book each other. Only you know; the list is under Profile.
        </li>
        <li>
          You can delete individual posts and uploads at any time. Content hidden by a moderator is
          retained so the decision can be reviewed.
        </li>
      </ul>

      <h2>How long it is kept</h2>
      <ul>
        <li>What is yours stays until you delete it or your account. Notifications go after 90 days, and study rooms when they end.</li>
        <li>
          Your institute has a log of actions such as a role being changed or an account being
          suspended. It carries the name of the person at the time, and stays after an account is
          deleted, so that the institute can show what was done.
        </li>
      </ul>

      <h2>Security</h2>
      <p>
        Passwords are stored as bcrypt hashes and are never readable, including by us. Sessions are
        signed tokens that expire after thirty days, and changing your password signs out every
        other device.
      </p>

      <h2>Reaching a person</h2>
      <p>
        Every campus has moderators who can act on reports. For anything they cannot resolve,
        contact your institute&apos;s placement or student affairs office, who hold the relationship
        with us.
      </p>
      <ReachUs />
    </div>
  );
}
