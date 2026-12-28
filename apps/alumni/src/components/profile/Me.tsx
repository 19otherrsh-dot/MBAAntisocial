'use client';

import { useState } from 'react';
import { HELP_TOPICS, HELP_TOPIC_IDS, type HelpTopic } from '@campus/core/alumni/topics';
import { CHOICE_IDS, PURPOSES, type Choice } from '@campus/core/alumni/purposes';
import { GUARDED, GUARDED_FIELDS, LEVELS, LEVEL_IDS } from '@campus/core/alumni/visibility';
import { formatDate } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Banner } from '@campus/ui/Display';
import { Checkbox, Input, Select, Switch, Textarea } from '@campus/ui/Field';
import PicturePick from '@campus/ui/PicturePick';
import { useToast } from '@campus/ui/Toast';
import BlockedPeople from '@campus/ui/security/BlockedPeople';
import SecuritySettings from '@campus/ui/security/SecuritySettings';
import { api, errorMessage } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import { leave } from '@/lib/client/leave';
import { useViewer } from '@/lib/client/viewer';
import type { OwnProfile } from '@/lib/people/profile';
import styles from '@/app/(app)/app.module.css';
import LeaveOrExport from '../LeaveOrExport';
import SignOutButton from '../SignOut';
import Emails from './Emails';

export default function Me() {
  const viewer = useViewer();
  const { data, error, refetch, mutate } = useApiQuery<OwnProfile>(viewer.isAlum ? '/api/me/profile' : null);
  return (
    <>
      <div className={styles.head}>
        <div>
          <h1>You</h1>
          <p>{viewer.isAlum ? 'What other alumni see, and who gets to see it.' : `You are here as staff of ${viewer.college}.`}</p>
        </div>
        <div className="row gap-2">
          {viewer.isAlum && <ButtonLink href={`/people/${viewer.id}`} variant="secondary">See your page</ButtonLink>}
          <SignOutButton />
        </div>
      </div>
      <div className={styles.narrow}>
        <LoadProblem error={error} />
        {viewer.isAlum && !data && !error && <div className="skeleton" style={{ height: 420 }} />}
        {data && <Details profile={data} onPicture={(image) => mutate((profile) => ({ ...profile, image }))} />}
        {data && <Privacy profile={data} onChanged={refetch} />}
        <Emails />
        <BlockedPeople />
        <SecuritySettings leave={leave} />
        <LeaveOrExport onDeleted={() => leave('/')} />
      </div>
    </>
  );
}

function Details({ profile, onPicture }: { profile: OwnProfile; onPicture: (image: string) => void }) {
  const toast = useToast();
  const [form, setForm] = useState(() => ({
    name: profile.name, employer: profile.employer, jobTitle: profile.jobTitle, industry: profile.industry, city: profile.city, phone: profile.phone, about: profile.about,
  }));
  const [skills, setSkills] = useState(profile.skills.join(', '));
  const [helpWith, setHelpWith] = useState<HelpTopic[]>(profile.helpWith);
  const save = useAction(async () => {
    await api.patch('/api/me/profile', { ...form, skills: skills.split(',').map((skill) => skill.trim()).filter(Boolean), helpWith });
    toast.success('Saved');
  });
  const bind = (field: keyof typeof form) => ({
    value: form[field], onChange: (event: { target: { value: string } }) => setForm({ ...form, [field]: event.target.value }), error: save.fieldErrors[field],
  });
  return (
    <form className={styles.card} onSubmit={(event) => { event.preventDefault(); void save.run(); }}>
      <div>
        <h2 className={styles.section}>Your profile</h2>
        <p className={styles.hint}>{[profile.programme, `class of ${profile.gradYear}`].filter(Boolean).join(', ')}. Your college keeps this part; ask its alumni office if it is wrong.</p>
      </div>
      {save.error && Object.keys(save.fieldErrors).length === 0 && <Banner variant="danger">{save.error}</Banner>}
      <div>
        <PicturePick name={profile.name} image={profile.image} seed={profile.id} onChange={onPicture} />
        <p className={styles.hint}>Seen beside your name by anyone who can see what you post or your page, and by students you offer to help.</p>
      </div>
      <Input label="Name" autoComplete="name" maxLength={80} {...bind('name')} />
      <div className={styles.two}>
        <Input label="Job title" optional autoComplete="organization-title" maxLength={160} {...bind('jobTitle')} />
        <Input label="Employer" optional autoComplete="organization" maxLength={160} {...bind('employer')} />
        <Input label="Industry" optional maxLength={80} {...bind('industry')} />
        <Input label="City" optional autoComplete="address-level2" maxLength={80} {...bind('city')} />
      </div>
      <Input label="Phone" optional type="tel" autoComplete="tel" maxLength={30} {...bind('phone')} hint={`Visible to: ${LEVELS[profile.visibility.phone].label.toLowerCase()}. Change it below.`} />
      <Textarea label="About you" optional rows={3} maxLength={600} showCount {...bind('about')} />
      <Input label="What you know about" optional placeholder="Pricing, supply chains, sailing" hint="Separate with commas. Up to 20." value={skills} onChange={(event) => setSkills(event.target.value)} error={Object.entries(save.fieldErrors).find(([field]) => field.startsWith('skills'))?.[1]} />
      <fieldset className={styles.stack} style={{ border: 0, padding: 0, margin: 0, gap: 'var(--s-3)' }}>
        <legend style={{ fontSize: 'var(--t-sm)', fontWeight: 560, marginBottom: 'var(--s-2)' }}>Happy to help with</legend>
        {HELP_TOPIC_IDS.map((topic) => (
          <Checkbox key={topic} label={HELP_TOPICS[topic]} checked={helpWith.includes(topic)} onChange={(on) => setHelpWith(on ? [...helpWith, topic] : helpWith.filter((entry) => entry !== topic))} />
        ))}
      </fieldset>
      <div><Button type="submit" loading={save.pending}>Save</Button></div>
    </form>
  );
}

/** Every change here takes effect at once, so there is no unsaved privacy setting to be caught out by. */
function Privacy({ profile, onChanged }: { profile: OwnProfile; onChanged: () => void }) {
  const toast = useToast();
  const [visibility, setVisibility] = useState(profile.visibility);
  const [choices, setChoices] = useState<Record<Choice, boolean>>({ directory: profile.listed, college_email: profile.collegeEmail });
  const attempt = async (work: () => Promise<unknown>, undo: () => void) => {
    try {
      await work();
      toast.success('Saved');
    } catch (caught) {
      undo();
      toast.error('Not saved', errorMessage(caught));
    }
  };
  return (
    <section className={styles.card} aria-labelledby="privacy">
      <div>
        <h2 id="privacy" className={styles.section}>Who sees what</h2>
        <p className={styles.hint}>Changes here take effect straight away.</p>
      </div>
      {CHOICE_IDS.map((choice) => (
        <Switch
          key={choice}
          label={PURPOSES[choice].label}
          hint={PURPOSES[choice].detail}
          checked={choices[choice]}
          onChange={(granted) => {
            setChoices({ ...choices, [choice]: granted });
            void attempt(async () => { await api.post('/api/me/profile', { choice, granted }); onChanged(); }, () => setChoices(choices));
          }}
        />
      ))}
      <div className={styles.two}>
        {GUARDED_FIELDS.map((field) => (
          <Select
            key={field}
            label={GUARDED[field].label}
            value={visibility[field]}
            options={LEVEL_IDS.map((level) => ({ value: level, label: LEVELS[level].label }))}
            onChange={(event) => {
              const next = { ...visibility, [field]: event.target.value } as typeof visibility;
              setVisibility(next);
              void attempt(() => api.patch('/api/me/profile', { visibility: next }), () => setVisibility(visibility));
            }}
          />
        ))}
      </div>
      <p className={styles.hint}>Your college has its own list of who graduated, which may hold an email or number you gave it. Hiding something here hides it from this app, not from the college’s own list.</p>
      {profile.consents.length > 0 && (
        <details>
          <summary className={styles.hint} style={{ cursor: 'pointer' }}>What you have agreed to</summary>
          <ul className={styles.hint} style={{ marginTop: 'var(--s-2)', paddingLeft: 'var(--s-4)' }}>
            {profile.consents.map((entry) => <li key={`${entry.purpose}${entry.at}`}>{formatDate(entry.at)}: {entry.granted ? 'Yes' : 'No'} to “{entry.label}”</li>)}
          </ul>
        </details>
      )}
    </section>
  );
}
