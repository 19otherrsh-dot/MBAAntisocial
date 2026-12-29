import type { Metadata } from 'next';
import { ArrowRight, Award, BarChart3, CalendarRange, Check, FileSpreadsheet, Gamepad2, HandHeart, KeyRound, Lightbulb, Lock, Palette, PencilLine, ScrollText, Ticket, Users } from 'lucide-react';
import { APPS } from '@campus/core/apps';
import { EVERY_UNIT } from '@campus/core/lessons/course';
import { EVERY_PORTAL } from '@campus/core/portals';
import ButtonLink from '@campus/ui/ButtonLink';
import { Explain } from '@campus/ui/Display';
import Mascot from '@/components/game/Mascot';
import { Points, Section, type Point } from '../sections';
import styles from '../landing.module.css';
import EnquiryForm from './EnquiryForm';

export const metadata: Metadata = {
  title: { absolute: `${APPS.student.name} for colleges` },
  description: 'One app made for students to open every day, and one for your alumni to come back to. Start with a free pilot.',
};

const lessons = EVERY_UNIT.flatMap((unit) => unit.lessons);
/** Counted from what is in the app, so that they stay true as it grows. */
const FIGURES = [
  { value: EVERY_PORTAL.length, label: 'fields of study, each with its own tools' },
  { value: lessons.length, label: 'short lessons, ready on the first day' },
  { value: lessons.reduce((sum, { exercises }) => sum + exercises.length, 0), label: 'questions, each with the reason why' },
];

const PLACEMENT: readonly Point[] = [
  { icon: BarChart3, tone: 'violet', title: 'See if a batch is ready', body: 'CVs, mock interviews and practice, as figures for groups. You see where to help before the season starts, and nobody is singled out.' },
  { icon: CalendarRange, tone: 'blue', title: 'Run the season in one place', body: 'Put in who is visiting and when. Every student gets a countdown, a plan for the day, and a reminder.' },
  { icon: Users, tone: 'teal', title: 'Seniors who prepare juniors', body: 'Mocks are booked in two taps, and what each panel asked stays with your college, year after year.' },
];
const LESSONS: readonly Point[] = [
  { icon: Gamepad2, tone: 'violet', title: 'Made to be opened every day', body: 'Short lessons on a path, a daily goal, and a weekly league with classmates for those who want one. A streak forgives a missed day.' },
  { icon: PencilLine, tone: 'amber', title: 'Write your own', body: 'How placements run here, what your recruiters ask, the week before the exam. Type them, or paste them from Excel. They come first on every student’s path.' },
  { icon: Lightbulb, tone: 'teal', title: 'See what they find hard', body: 'Which questions a batch gets wrong, in your lessons and ours, so that one class can put it right. Groups only, never a name.' },
];
const ALUMNI: readonly Point[] = [
  { icon: FileSpreadsheet, tone: 'amber', title: 'Bring your list as it is', body: 'Upload the Excel file you have. Duplicates are found, mistakes are listed, and the whole upload can be undone.' },
  { icon: Ticket, tone: 'rose', title: 'Reunions, from invitation to door', body: 'Tickets, guests, a waiting list, and a check-in at the door that works without a signal.' },
  { icon: HandHeart, tone: 'teal', title: 'Giving, with the paperwork done', body: 'Campaigns, pledges and receipts. The money goes to your own payment account, not through ours.' },
];
const CONTROL: readonly Point[] = [
  { icon: Lock, tone: 'slate', title: 'Your college’s data is kept apart', body: 'People see their own college. Staff see figures for groups, and never what someone wrote in private.' },
  { icon: KeyRound, tone: 'violet', title: 'Two steps for staff', body: 'Anyone who can change things for others confirms it is them with a code. Each change is written down, with who made it.' },
  { icon: Palette, tone: 'blue', title: 'It looks like yours', body: 'Your logo, your colour, and your own web address if you want one.' },
];
const STEPS = [
  { title: 'A short call', body: 'You show us how things work today. We show you the app with sample data, not slides.' },
  { title: 'A free pilot', body: 'One batch or one department, for a few weeks. We agree beforehand what it should achieve, and you see the same figures as we do.' },
  { title: 'You decide', body: 'If it worked, one price a year for the whole college, with a proper invoice. If it did not, you owe nothing.' },
];

export default function CollegesPage() {
  return (
    <>
      <header className={styles.hero}>
        <Mascot mood="proud" size={112} />
        <h1 className={styles.title}>Students who are ready. Alumni who come back.</h1>
        <p className={styles.subtitle}>One app made for students to open every day, because it feels like a game, and one that brings your alumni back. Made so that your placement and alumni offices can run them on their own.</p>
        <div className={styles.heroActions}>
          <ButtonLink href="#ask" size="lg" iconAfter={<ArrowRight size={17} />}>Ask for a demo</ButtonLink>
          <ButtonLink href="/#fields" size="lg" variant="secondary">Try what students see</ButtonLink>
        </div>
        <dl className={styles.figures}>
          {FIGURES.map(({ value, label }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      </header>

      <Section id="lessons" title="Lessons, ours and yours"><Points points={LESSONS} /></Section>
      <Section id="placement" title="For the placement office"><Points points={PLACEMENT} /></Section>
      <Section id="alumni" title="For the alumni office"><Points points={ALUMNI} /></Section>
      <Section id="control" title="For whoever has to say yes"><Points points={CONTROL} /></Section>

      <Section id="start" title="How it starts">
        <ol className={styles.steps}>
          {STEPS.map(({ title, body }, index) => <li key={title} className={styles.step}><span className={styles.stepNumber} aria-hidden>{index + 1}</span><h3 className={styles.featureTitle}>{title}</h3><p className={styles.featureBody}>{body}</p></li>)}
        </ol>
      </Section>

      <Section id="questions" title="What colleges ask us">
        <div className={styles.questions}>
          <Explain title="Do students have to install anything?">No. It opens in the browser on any phone. They can add it to their home screen, and it then behaves like any other app.</Explain>
          <Explain title="Who can see what a student does?">The student. Staff see figures for groups, such as how many in a batch have a CV. Points and leagues are only shown to others if a student asks for that.</Explain>
          <Explain title="Does it take teachers’ time?">No. The lessons are ready, and seniors, classmates and the app do the rest. If your office wants to write some of its own, five questions make a lesson.</Explain>
          <Explain title="We only want one of the two apps.">That is fine. Each works on its own. Together, students can ask your alumni for advice, a mock interview or a referral.</Explain>
          <Explain title="Can people take their data with them?">Yes. Anyone can download what is stored about them, or delete their account, without asking us.</Explain>
        </div>
      </Section>

      <section id="ask" className={styles.ask} aria-labelledby="ask-title">
        <div className={styles.askWords}>
          <Award size={34} aria-hidden />
          <h2 id="ask-title" className={styles.sectionTitle}>See it with your own eyes</h2>
          <p className={styles.sectionBody}>Tell us about your college. A person reads every one of these and writes back to set up a call.</p>
          <ul className={styles.askList}>{['Free to try, with no card', 'Nothing to install', 'One batch is enough to begin'].map((line) => <li key={line}><Check size={17} strokeWidth={3} aria-hidden /> {line}</li>)}</ul>
          <p className={styles.askSmall}><ScrollText size={15} aria-hidden /> We use what you write here only to answer you.</p>
        </div>
        <EnquiryForm />
      </section>
    </>
  );
}
