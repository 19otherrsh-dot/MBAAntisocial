'use client';

import { useState } from 'react';
import Link from 'next/link';
import { COLLEGE_SIZES, ENQUIRY_ROLES, ENQUIRY_WANTS } from '@campus/core/enquiries/form';
import Button from '@campus/ui/Button';
import { Banner } from '@campus/ui/Display';
import { Input, Select, Textarea } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import Mascot from '@/components/game/Mascot';
import styles from '../landing.module.css';

const EMPTY = { name: '', email: '', phone: '', college: '', role: '', size: '', wants: 'unsure', message: '', website: '' };
const choices = (from: Record<string, string>) => Object.entries(from).map(([value, label]) => ({ value, label }));

export default function EnquiryForm() {
  const [form, setForm] = useState(EMPTY);
  const [sent, setSent] = useState(false);
  const send = useAction(async () => { await api.post('/api/enquiries', form); setSent(true); });
  const bind = (name: keyof typeof EMPTY) => ({
    name, value: form[name], error: send.fieldErrors[name],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm((current) => ({ ...current, [name]: event.target.value })),
  });

  if (sent) {
    return (
      <div className={styles.askForm} role="status">
        <Mascot mood="cheer" size={110} />
        <h3 className={styles.featureTitle}>Thank you, {form.name.split(' ')[0]}</h3>
        <p className={styles.featureBody}>We have it, and will write to {form.email}. Until then, <Link href="/#fields" className={styles.link}>try a lesson</Link> and see what your students would.</p>
      </div>
    );
  }
  return (
    <form className={styles.askForm} onSubmit={(event) => { event.preventDefault(); void send.run(); }} noValidate>
      <Input label="Your name" autoComplete="name" maxLength={80} {...bind('name')} />
      <Input label="College" autoComplete="organization" maxLength={120} {...bind('college')} />
      <div className={styles.askPair}>
        <Input label="Work email" type="email" autoComplete="email" maxLength={160} {...bind('email')} />
        <Input label="Phone" optional type="tel" autoComplete="tel" maxLength={24} {...bind('phone')} />
      </div>
      <div className={styles.askPair}>
        <Select label="Where you work" placeholder="Choose one" options={choices(ENQUIRY_ROLES)} {...bind('role')} />
        <Select label="Students" placeholder="Choose one" options={choices(COLLEGE_SIZES)} {...bind('size')} />
      </div>
      <Select label="You are interested in" options={choices(ENQUIRY_WANTS)} {...bind('wants')} />
      <Textarea label="Anything we should know" optional rows={3} maxLength={1000} {...bind('message')} />
      {/* For programs that fill in every box they find. People never see it, and neither does a screen reader. */}
      <div className={styles.trap} aria-hidden><label>Website<input tabIndex={-1} autoComplete="off" name="website" value={form.website} onChange={bind('website').onChange} /></label></div>
      {send.error && Object.keys(send.fieldErrors).length === 0 && <Banner variant="danger">{send.error}</Banner>}
      <Button type="submit" size="lg" fullWidth loading={send.pending}>Ask for a demo</Button>
      <p className={styles.askSmall}>We keep this for up to a year after we last spoke. <Link href="/legal/privacy" className={styles.link}>Privacy</Link></p>
    </form>
  );
}
