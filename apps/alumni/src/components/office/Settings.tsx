'use client';

import { useState } from 'react';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { Banner } from '@campus/ui/Display';
import { Input, Switch } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import type { OfficeOverview } from '@/lib/records/service';
import styles from '@/app/(app)/app.module.css';
import Head from './Head';

export default function Settings() {
  const { data, error } = useApiQuery<OfficeOverview>('/api/office/overview');
  return (
    <>
      <Head title="Settings" body="How people reach you, and who can ask to join." />
      <LoadProblem error={error} />
      {data ? <Form initial={{ replyTo: data.replyTo, joinOpen: data.joinOpen }} /> : !error && <div className="skeleton" style={{ height: 240 }} />}
    </>
  );
}

function Form({ initial }: { initial: { replyTo: string; joinOpen: boolean } }) {
  const toast = useToast();
  const [form, setForm] = useState(initial);
  const save = useAction(async () => {
    await api.patch('/api/office/settings', form);
    toast.success('Saved');
  });
  return (
    <form className={`${styles.card} ${styles.narrow}`} noValidate onSubmit={(event) => { event.preventDefault(); void save.run(); }}>
      {save.error && Object.keys(save.fieldErrors).length === 0 && <Banner variant="danger">{save.error}</Banner>}
      <Switch checked={form.joinOpen} onChange={(joinOpen) => setForm({ ...form, joinOpen })} label="Let people ask to join" hint="Keeps your join page and its QR code open. Personal links work either way." />
      <Input label="Replies go to" optional type="email" placeholder="alumni@college.edu" hint="Where an answer to one of your emails lands." value={form.replyTo} onChange={(event) => setForm({ ...form, replyTo: event.target.value })} error={save.fieldErrors.replyTo} />
      <div><Button type="submit" loading={save.pending}>Save</Button></div>
    </form>
  );
}
