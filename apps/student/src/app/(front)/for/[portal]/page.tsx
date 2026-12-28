import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Compass, Dumbbell, Trophy } from 'lucide-react';
import { APPS } from '@campus/core/apps';
import { brandCss } from '@campus/core/branding/palette';
import { COMP_CATEGORY_META, ROLE_TRACK_META } from '@campus/core/constants';
import { isPortal, PORTAL_IDS, PORTALS } from '@campus/core/portals';
import { KIND_META } from '@campus/core/practice/kinds';
import BrandStyle from '@campus/ui/BrandStyle';
import ButtonLink from '@campus/ui/ButtonLink';
import { Points, Section, type Point } from '../../sections';
import { FOR_EVERYONE } from '../../shared';
import styles from '../../landing.module.css';

type Props = { params: Promise<{ portal: string }> };

export const generateStaticParams = () => PORTAL_IDS.map((portal) => ({ portal }));

const find = async ({ params }: Props) => {
  const { portal } = await params;
  return isPortal(portal) ? PORTALS[portal] : null;
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const portal = await find(props);
  if (!portal) return {};
  return { title: { absolute: `${APPS.student.name} for ${portal.id === 'general' ? 'every other field' : portal.name.toLowerCase()}` }, description: `${portal.promise} ${portal.forWhom}` };
}

const LOOKS: ReadonlyArray<Pick<Point, 'icon' | 'tone'>> = [{ icon: Dumbbell, tone: 'violet' }, { icon: Compass, tone: 'blue' }, { icon: Trophy, tone: 'amber' }];

export default async function PortalPage(props: Props) {
  const portal = await find(props);
  if (!portal) notFound();
  const lists = [
    { title: 'Where people go', items: portal.tracks.map((track) => ROLE_TRACK_META[track].label) },
    { title: 'What you can practise', items: portal.practice.map((kind) => KIND_META[kind].label) },
    { title: portal.words.contests, items: portal.contests.filter((kind) => kind !== 'general').map((kind) => COMP_CATEGORY_META[kind].label) },
    { title: 'Exams people here are sitting', items: portal.exams },
  ];
  return (
    <>
      <BrandStyle css={brandCss(portal.colour)} />
      <header className={styles.hero}>
        <Link href="/#fields" className={styles.eyebrowPill}><span className={styles.pulseDot} aria-hidden />{portal.name}</Link>
        <h1 className={styles.title}>{portal.promise}</h1>
        <p className={styles.subtitle}>{portal.forWhom}</p>
        <div className={styles.heroActions}>
          <ButtonLink href={`/register?field=${portal.id}`} size="lg" iconAfter={<ArrowRight size={17} />}>Join your campus</ButtonLink>
          <ButtonLink href={`/try/${portal.id}`} size="lg" variant="secondary">Try a lesson first</ButtonLink>
        </div>
        <p className={styles.heroNote}><Link href="/#fields" className={styles.link}>I study something else</Link></p>
      </header>

      <Section id="yours" title="Made for your field">
        <Points wide points={portal.highlights.map((highlight, index) => ({ ...LOOKS[index % LOOKS.length], ...highlight }))} />
      </Section>

      <Section id="inside" title="What is inside">
        <div className={styles.lists}>
          {lists.filter(({ items }) => items.length > 0).map(({ title, items }) => (
            <div key={title}>
              <h3 className={styles.listTitle}>{title}</h3>
              <ul className={styles.list}>{items.map((item) => <li key={item} className={styles.listItem}>{item}</li>)}</ul>
            </div>
          ))}
        </div>
      </Section>

      <Section id="everyone" title="And what everyone gets"><Points points={FOR_EVERYONE} /></Section>
    </>
  );
}
