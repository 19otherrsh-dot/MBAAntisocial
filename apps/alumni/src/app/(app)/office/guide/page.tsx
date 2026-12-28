import type { Metadata } from 'next';
import Link from 'next/link';
import Head from '@/components/office/Head';
import styles from '../../app.module.css';

export const metadata: Metadata = { title: 'Guide' };

const To = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href} style={{ color: 'var(--accent-text)', textDecoration: 'underline' }}>{children}</Link>;

interface Topic {
  id: string;
  title: string;
  steps: React.ReactNode[];
}
/** For whoever runs the office, including the person who takes over next year. */
const TOPICS: readonly Topic[] = [
  {
    id: 'week',
    title: 'Every week, about ten minutes',
    steps: [
      <>Open <To href="/office">Overview</To>. Anything under Needs you is waiting for a person: someone to let in, a post to look at, a record to delete.</>,
      <>Look at Help for students in <To href="/office/insights">Insights</To>. If requests have waited more than a week, a call to that alum does more than another email.</>,
      <>Post something, or thank someone, on <To href="/home">the home page</To>.</>,
    ],
  },
  {
    id: 'import',
    title: 'Bring in a list',
    steps: [
      <>Go to <To href="/office/import">Import</To> and choose your Excel or CSV file. The first row should be headings. Only a name and a graduating year are needed.</>,
      <>Say which column is which. Columns you leave out are not stored.</>,
      <>Read the preview. Rows with a problem are listed, and you can download them, fix them and import them later.</>,
      <>Import. If it was the wrong file, open it again on the same page and undo it, within 30 days.</>,
      <>Only upload details your college is allowed to hold and use for this.</>,
    ],
  },
  {
    id: 'invite',
    title: 'Invite people',
    steps: [
      <>Go to <To href="/office/email">Email</To>, write an email, and choose Invite people to join. Each person gets their own link with their details filled in.</>,
      <>Choose one batch first, and send a test to yourself.</>,
      <>No email for someone? Find them in <To href="/office/records">Records</To> and copy their link, then send it on WhatsApp. The link is theirs alone, so do not post it in a group.</>,
      <>For a group, share the join page or its QR code from <To href="/office">Overview</To>. Anyone not on your list waits for a batchmate or for you.</>,
    ],
  },
  {
    id: 'approve',
    title: 'Decide who gets in',
    steps: [
      <>In <To href="/office/approvals">Approvals</To>, compare what they wrote with the record we suggest. Look at who vouched for them, and at anyone who does not know them.</>,
      <>Not sure? Ring them, or ask a batchmate. Letting in the wrong person shows them your alumni directory.</>,
      <>Declining is kept in the activity log, with your name.</>,
    ],
  },
  {
    id: 'mentors',
    title: 'Find mentors',
    steps: [
      <>Pick three or four alumni who already answer students, and ask them yourself. A personal request works better than an email to everyone.</>,
      <>Ask them to open Help, then Settings, and switch on Take requests from students. They choose their hours and how many requests they can take in a month.</>,
      <>Tell students’ representatives who is there, so the first requests go to someone expecting them.</>,
    ],
  },
  {
    id: 'events',
    title: 'Run an event',
    steps: [
      <>Under <To href="/organise">Events</To>, make a draft, check it, and publish it. Only then can people see it.</>,
      <>On the day, open the event and choose Check people in. Open it once while you still have a signal: after that it works without one.</>,
      <>If plans change, change the time or place on the event. Everyone booked is told. Cancelling it starts refunds.</>,
    ],
  },
  {
    id: 'giving',
    title: 'Raise money',
    steps: [
      <>Talk to your accountant first. Under <To href="/office/giving">Giving</To>, Set-up, fill in your college’s PAN and approval number, and have them look at the sample receipt.</>,
      <>Write an appeal for one thing people can picture. Save it as a draft, look at it, then open it. Tell people about it on <To href="/home">the home page</To> and by <To href="/office/email">email</To>.</>,
      <>A cheque or a transfer came in? Under Gifts, press Record a gift. It counts, and gets a receipt with the next number.</>,
      <>Under Promises, choose Late. Ring those people: they meant to give.</>,
      <>In April, open Tax statement and ask everyone who is missing a tax number. Give both files to your accountant, who files Form 113 by 31 May. Then send each donor the certificate it makes.</>,
      <>Never take a gift from a foreign citizen into the ordinary account, whatever they prefer. An OCI card holder is a foreign citizen for this.</>,
    ],
  },
  {
    id: 'money',
    title: 'Refund someone',
    steps: [
      <>Find the payment in <To href="/office/payments">Payments</To> and press Refund. The money goes back from your college’s own Razorpay account.</>,
      <>It can take a few days to reach them. If a refund shows as failed, press Refund again.</>,
      <>A gift goes back whole, and its receipt is cancelled. If its year has already been reported to the tax department, tell your accountant: the statement needs correcting.</>,
    ],
  },
  {
    id: 'wrong',
    title: 'When something goes wrong',
    steps: [
      <>Someone says they never asked for your email: find them in <To href="/office/records">Records</To> and delete or correct the record. Every invitation also has a link that does this for them.</>,
      <>A post is abusive or false: open <To href="/office/reports">Reported posts</To> and hide it, or only the reply that is the trouble, or keep it if it is fine. What you hide can be put back.</>,
      <>You think someone has seen what they should not have: write down what you saw and when, change nothing, and tell your college’s data protection contact and the platform team the same day. The law sets short deadlines for this.</>,
      <>You are leaving the job: ask your college’s administrator to invite whoever takes over, then to remove your access. Do not hand over your password.</>,
    ],
  },
];

export default function GuidePage() {
  return (
    <>
      <Head title="Guide" body="How to do the things an alumni office does, in the order you will need them." />
      <div className={`${styles.stack} ${styles.guide}`}>
        <nav aria-label="In this guide" className={styles.card}>
          <ul>{TOPICS.map(({ id, title }) => <li key={id}><a href={`#${id}`} style={{ color: 'var(--accent-text)', textDecoration: 'underline' }}>{title}</a></li>)}</ul>
        </nav>
        {TOPICS.map(({ id, title, steps }) => (
          <section key={id} id={id} className={styles.card} aria-labelledby={`${id}-title`}>
            <h2 id={`${id}-title`} className={styles.section}>{title}</h2>
            <ol>{steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
          </section>
        ))}
      </div>
    </>
  );
}
