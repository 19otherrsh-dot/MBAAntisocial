'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Sparkles } from 'lucide-react';
import Button from '@campus/ui/Button';
import { Switch, Textarea } from '@campus/ui/Field';
import { Banner, Chip } from '@campus/ui/Display';
import { useAction } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { useMe } from '@/lib/client/me';
import { api } from '@campus/ui/client/api';
import { ROLE_TRACK_META, SESSION_TYPE_META, type SessionType } from '@campus/core/constants';
import { cn } from '@campus/core/utils';
import styles from '../app.module.css';
import { portalOf } from '@campus/core/portals';
import { isSenior, type Studies } from '@campus/core/portals/studies';
import StudiesFields from '@campus/ui/portals/StudiesFields';

/**
 * A single short step after sign-up.
 *
 * Deliberately skippable and deliberately short. The only thing genuinely worth
 * asking a senior up front is whether they want to host, because that is
 * the side of the marketplace that has to exist first.
 */
export default function OnboardingPage() {
  const router = useRouter();
  const { me, loading, patch } = useMe();

  const [bio, setBio] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [wantsToHost, setWantsToHost] = useState(false);
  const [pickedOffers, setOffers] = useState<SessionType[] | null>(null);
  const [optIn, setOptIn] = useState(false);
  // Pre-filled from the account; confirmed here because single sign-on cannot know it.
  const [chosen, setStudies] = useState<Studies | null>(null);
  const studies = chosen ?? (me?.course ? { portal: me.portal, course: me.course, department: me.department, years: me.years, year: me.year } : null);
  const portal = portalOf(studies?.portal ?? me?.portal);
  const offers = pickedOffers ?? [...portal.sessions];
  const mayHost = Boolean(me?.canMentor) || (studies !== null && isSenior(studies));

  /*
   * The app shell sends an account here until `onboardedAt` is set. Patching it
   * locally as well as on the server means the shell lets go straight away.
   */
  const leave = () => {
    patch({ onboardedAt: new Date().toISOString() });
    router.replace('/home');
  };

  const finish = useAction(async () => {
    await api.patch('/api/me', {
      ...(studies ? { studies } : {}),
      bio: bio.trim(),
      specializations: interests,
      leaderboardOptIn: optIn,
      // Hosting is offered to seniors, including those who just said so.
      ...(mayHost
        ? { mentorProfile: { acceptingBookings: wantsToHost, offers } }
        : {}),
    });

    leave();
  });

  const skip = useButtonAction(async () => {
    await api.patch('/api/me', { markOnboarded: true });
    leave();
  });

  if (loading || !me) {
    return <div className="skeleton" style={{ height: 380 }} />;
  }

  return (
    <>
      <div>
        <h2 className={styles.pageTitle}>One minute, then you are in</h2>
        <p className={styles.pageSubtitle}>
          All of this is editable later, and all of it is optional.
        </p>
      </div>

      {finish.error && <Banner variant="danger">{finish.error}</Banner>}

      <section className={styles.settingsGroup}>
        <div>
          <h3 className={styles.settingsTitle}>What you study</h3>
          <p className={styles.settingsHint}>
            This decides which tools and words you get, and whether you can host sessions for juniors. It is fixed once you finish setup.
          </p>
        </div>
        <StudiesFields value={studies} onChange={setStudies} errors={finish.fieldErrors} finished={me.role === 'alumni'} />
      </section>

      <section className={styles.settingsGroup}>
        <div>
          <h3 className={styles.settingsTitle}>What are you aiming at?</h3>
          <p className={styles.settingsHint}>
            Helps seniors know what to prepare for. Pick as many as apply.
          </p>
        </div>

        <div className={styles.checkGrid}>
          {portal.tracks.map((track) => ROLE_TRACK_META[track].label).map((tag) => {
            const selected = interests.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={selected}
                className={cn(styles.checkTile, selected && styles.checkTileActive)}
                onClick={() =>
                  setInterests((current) =>
                    selected ? current.filter((value) => value !== tag) : [...current, tag]
                  )
                }
              >
                {tag}
              </button>
            );
          })}
        </div>

        <Textarea
          label="A line about you"
          placeholder={
            mayHost ? portal.examples.seniorBio : portal.examples.bio
          }
          value={bio}
          onChange={(event) => setBio(event.target.value)}
          maxLength={500}
          showCount
          rows={3}
          optional
        />
      </section>

      {mayHost && (
        <section className={styles.settingsGroup}>
          <div>
            <h3 className={styles.settingsTitle}>
              <Sparkles size={16} style={{ color: 'var(--teal)', marginRight: 6, display: 'inline' }} />
              Will you host?
            </h3>
            <p className={styles.settingsHint}>
              You publish specific windows — nobody gets your number, and nothing arrives outside
              the slots you choose. This is the part juniors cannot do without.
            </p>
          </div>

          <Switch
            label="Yes, I will take mock sessions"
            hint="You can turn this off any week you need to."
            checked={wantsToHost}
            onChange={setWantsToHost}
          />

          {wantsToHost && (
            <div>
              <span className={styles.settingsTitle} style={{ fontSize: 'var(--t-sm)' }}>
                What you are up for
              </span>
              <div className={styles.checkGrid} style={{ marginTop: 'var(--s-2)' }}>
                {portal.sessions.map((type) => {
                  const selected = offers.includes(type);
                  return (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={selected}
                      className={cn(styles.checkTile, selected && styles.checkTileActive)}
                      onClick={() =>
                        setOffers(selected ? offers.filter((value) => value !== type) : [...offers, type])
                      }
                    >
                      {SESSION_TYPE_META[type].label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      <section className={styles.settingsGroup}>
        <div>
          <h3 className={styles.settingsTitle}>Leaderboard</h3>
          <p className={styles.settingsHint}>
            Off unless you say otherwise. Public ranking is a known stressor for this crowd, so it is
            never switched on for you.
          </p>
        </div>

        <Switch
          label="List me on the campus leaderboard"
          hint="Karma, points, and streak become visible to people at your school."
          checked={optIn}
          onChange={setOptIn}
        />
      </section>

      <div className="row gap-3 wrap">
        <Button
          size="lg"
          iconAfter={<ArrowRight size={16} />}
          onClick={() => finish.run()}
          loading={finish.pending}
        >
          Finish setup
        </Button>
        <Button size="lg" variant="ghost" onClick={() => skip.run()} loading={skip.pending}>
          Skip for now
        </Button>
        <Chip outline>Everything here is editable in your profile</Chip>
      </div>
    </>
  );
}
