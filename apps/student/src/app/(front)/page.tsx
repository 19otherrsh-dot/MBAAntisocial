import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, EyeOff, Scale, ShieldCheck } from 'lucide-react';
import { APPS } from '@campus/core/apps';
import { shadesOf } from '@campus/core/branding/palette';
import { EVERY_PORTAL } from '@campus/core/portals';
import ButtonLink from '@campus/ui/ButtonLink';
import { Points, Section } from './sections';
import { FOR_EVERYONE } from './shared';
import styles from './landing.module.css';

export const metadata: Metadata = { title: { absolute: `${APPS.student.name}: one app for college, whatever you study` } };

const PRINCIPLES = [
  { icon: EyeOff, title: 'No performance feed', body: 'In order of time, and it ends. This is not another place to build a personal brand at people you sit next to.' },
  { icon: Scale, title: 'No guilt', body: 'Streaks forgive a missed day. Notifications say what happened, not what you are missing.' },
  { icon: ShieldCheck, title: 'Safety first', body: 'Seniors decide how many people they see. Anyone can block or report anyone, and a person looks at every report.' },
];

export default function LandingPage() {
  return (
    <>
      <header className={styles.hero}>
        <h1 className={styles.title}>College, <span className={styles.titleAccent}>in one app</span></h1>
        <p className={styles.subtitle}>
          Engineering, medicine, law, management, commerce, arts or science. Your field gets its own tools. Everyone gets the same campus: seniors to ask, notes to find, and one feed.
        </p>
        <div className={styles.heroActions}>
          <ButtonLink href="/register" size="lg" iconAfter={<ArrowRight size={17} />}>Join your campus</ButtonLink>
          <ButtonLink href="/login" size="lg" variant="secondary">I already have an account</ButtonLink>
        </div>
        <p className={styles.heroNote}>Free for students. No ads on the feed, not now and not later.</p>
      </header>

      <Section id="fields" title="What do you study?" body="Pick your field to see what is in it for you.">
        <div className={styles.fields}>
          {EVERY_PORTAL.map(({ id, name, promise, colour }) => {
            const { light, dark } = shadesOf(colour);
            return (
              <Link
                key={id} href={`/for/${id}`} className={styles.field}
                style={{ '--field': light.accent, '--field-dark': dark.accent } as React.CSSProperties}
              >
                <span className={styles.fieldName}>{name}</span>
                <span className={styles.fieldPromise}>{promise}</span>
                <span className={styles.fieldGo} aria-hidden><ArrowRight size={17} /></span>
              </Link>
            );
          })}
        </div>
      </Section>

      <Section id="everyone" title="For everyone, whatever they study"><Points points={FOR_EVERYONE} /></Section>

      <Section id="principles" title="The name is a promise, not a joke" body="Students carry enough comparison already. This is built to be useful and then get out of the way.">
        <div className={styles.principles}>
          {PRINCIPLES.map(({ icon: Icon, title, body }) => (
            <div key={title} className={styles.principle}>
              <h3 className={styles.principleTitle}><Icon size={17} style={{ color: 'var(--accent)' }} />{title}</h3>
              <p className={styles.principleBody}>{body}</p>
            </div>
          ))}
        </div>
      </Section>

      <section className={styles.cta}>
        <div className={styles.ctaInner}>
          <h2 className={styles.ctaTitle}>Your seniors are one booking away</h2>
          <p className={styles.ctaBody}>Sign up with your college email, say what you study, and you are in.</p>
          <Link href="/register" className={styles.ctaButton}>Create your account <ArrowRight size={17} /></Link>
        </div>
      </section>
    </>
  );
}
