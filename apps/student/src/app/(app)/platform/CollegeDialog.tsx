'use client';

import { useState } from 'react';
import { EVERY_PORTAL } from '@campus/core/portals';
import { cn } from '@campus/core/utils';
import { METRIC_META, METRICS, PLAN_IDS, PLANS, type PlanId } from '@campus/core/plans/registry';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Input, Select, Switch, Textarea } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import BrandingFields from '@/components/college/BrandingFields';
import collegeStyles from '@/components/college/college.module.css';
import styles from '../app.module.css';
import { errorFor, toForm, toRequest, type CollegeForm, type CollegeRow } from './college-form';

interface CollegeDialogProps {
  college: CollegeRow | null;
  /** What to call a new one, when that is known already. */
  name?: string;
  onClose: () => void;
  onDone: () => void;
}

export default function CollegeDialog({ college, name = '', onClose, onDone }: CollegeDialogProps) {
  const [form, setForm] = useState<CollegeForm>(() => ({ ...toForm(college), ...(college ? {} : { name }) }));
  const toast = useToast();
  const set = <K extends keyof CollegeForm>(key: K, value: CollegeForm[K]) => setForm((current) => ({ ...current, [key]: value }));

  const save = useAction(async () => {
    if (college) await api.patch('/api/platform', { action: 'update', id: college.id, college: toRequest(form) });
    else await api.post('/api/platform', toRequest(form));
    toast.success(college ? 'Saved' : `${form.name} is ready`, college ? undefined : 'Invite its first admin next.');
    onDone();
  });
  const problem = (field: string) => errorFor(save.fieldErrors, field);
  const planLimits: Partial<Record<string, number>> = PLANS[form.plan].limits;

  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title={college ? `Edit ${college.name}` : 'Add a college'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={save.pending}>
            Cancel
          </Button>
          <Button onClick={() => save.run()} loading={save.pending} disabled={!form.name.trim() || form.portals.length === 0}>
            {college ? 'Save' : 'Create college'}
          </Button>
        </>
      }
    >
      {save.error && <Banner variant="danger">{save.error}</Banner>}

      <Input label="Name" value={form.name} onChange={(event) => set('name', event.target.value)} error={problem('name')} maxLength={120} autoFocus />

      <fieldset className={collegeStyles.group}>
        <legend>Who can join</legend>
        <Textarea
          label="Email domains"
          hint={
            college?.serverDomains.length
              ? `One per line. The server’s settings also add ${college.serverDomains.join(', ')}.`
              : 'One per line, like college.ac.in. Anyone with one of these addresses can sign up.'
          }
          value={form.emailDomains}
          onChange={(event) => set('emailDomains', event.target.value)}
          error={problem('emailDomains')}
          rows={2}
          optional
        />
        <Switch
          label="Open sign-up"
          hint="Lets people sign up when no email domain is set. With a domain set, only its addresses can join."
          checked={form.openSignup}
          onChange={(value) => set('openSignup', value)}
        />
      </fieldset>

      <fieldset className={collegeStyles.group}>
        <legend>Apps</legend>
        <Switch label="Student app" checked={form.apps.student} onChange={(student) => set('apps', { ...form.apps, student })} />
        <Switch label="Alumni app" checked={form.apps.alumni} onChange={(alumni) => set('apps', { ...form.apps, alumni })} />
        {problem('apps') && <Banner variant="danger">{problem('apps')}</Banner>}
        <Select
          label="Student feed"
          value={form.feed}
          onChange={(event) => set('feed', event.target.value as CollegeForm['feed'])}
          options={[{ value: 'platform', label: 'As set for the whole platform' }, { value: 'open', label: 'Shared with other colleges' }, { value: 'college', label: 'This college only' }]}
        />
      </fieldset>

      <BrandingFields
        college={form.name}
        value={form.branding}
        errors={{ logoUrl: problem('branding.logoUrl'), colour: problem('branding.colour') }}
        onChange={(branding) => set('branding', branding)}
      />
      <Textarea
        label="Web address"
        hint="One per line, like students.college.ac.in. Its DNS must also point at this app."
        value={form.hosts}
        onChange={(event) => set('hosts', event.target.value)}
        error={problem('hosts')}
        rows={2}
        optional
      />

      <fieldset className={collegeStyles.group}>
        <legend>Fields of study</legend>
        <div className={styles.checkGrid}>
          {EVERY_PORTAL.map(({ id, name }) => {
            const on = form.portals.includes(id);
            return (
              <button key={id} type="button" aria-pressed={on} className={cn(styles.checkTile, on && styles.checkTileActive)} onClick={() => set('portals', on ? form.portals.filter((each) => each !== id) : [...form.portals, id])}>{name}</button>
            );
          })}
        </div>
        <p className={styles.settingsHint}>{form.portals.length === 1 ? 'New students are not asked for their field.' : 'New students pick from these.'} Whoever is here already keeps theirs.</p>
        {problem('portals') && <Banner variant="danger">{problem('portals')}</Banner>}
      </fieldset>

      <div className={styles.checkGrid}>
        <Textarea
          label="Programmes"
          hint="One per line, with its length in years: B.Tech, 4"
          value={form.programmes}
          onChange={(event) => set('programmes', event.target.value)}
          error={problem('programmes')}
          rows={3}
          optional
        />
        <Textarea
          label="Departments"
          hint="One per line."
          value={form.departments}
          onChange={(event) => set('departments', event.target.value)}
          error={problem('departments')}
          rows={3}
          optional
        />
      </div>

      <fieldset className={collegeStyles.group}>
        <legend>Limits</legend>
        <Select
          label="Plan"
          hint="Limits only. Nobody is charged."
          value={form.plan}
          onChange={(event) => set('plan', event.target.value as PlanId)}
          options={PLAN_IDS.map((plan) => ({ value: plan, label: PLANS[plan].label }))}
        />
        <div className={styles.checkGrid}>
          {METRICS.map((metric) => (
            <Input
              key={metric}
              label={METRIC_META[metric].label}
              hint={METRIC_META[metric].period}
              inputMode="numeric"
              placeholder={planLimits[metric]?.toLocaleString('en-IN') ?? 'Server setting'}
              value={form.limits[metric]}
              onChange={(event) => set('limits', { ...form.limits, [metric]: event.target.value.replace(/\D/g, '') })}
              error={problem(`limits.${metric}`)}
              optional
            />
          ))}
        </div>
      </fieldset>
    </Dialog>
  );
}
