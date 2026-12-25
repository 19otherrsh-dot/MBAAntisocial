'use client';

import { Input, Textarea } from '@campus/ui/Field';
import { useSay } from '@campus/ui/Words';
import styles from '@/app/(app)/app.module.css';

export interface RequestDetails {
  gradYear: string;
  programme: string;
  rollNumber: string;
  note: string;
}

/** What helps a college or a batchmate recognise someone. */
export default function RequestFields({ value, onChange, errors }: { value: RequestDetails; onChange: (value: RequestDetails) => void; errors: Record<string, string> }) {
  const say = useSay();
  const bind = (field: keyof RequestDetails) => ({
    value: value[field],
    onChange: (event: { target: { value: string } }) => onChange({ ...value, [field]: event.target.value }),
    error: errors[field],
  });
  return (
    <>
      <div className={styles.two}>
        <Input label={say('Year you graduated')} inputMode="numeric" placeholder="2015" maxLength={4} required {...bind('gradYear')} />
        <Input label={say('Programme')} optional placeholder="MBA" maxLength={120} {...bind('programme')} />
      </div>
      <Input label={say('Roll number')} optional hint={say('Helps us find you faster, if you remember it.')} maxLength={60} {...bind('rollNumber')} />
      <Textarea label={say('Anything that helps people place you')} optional rows={2} maxLength={300} showCount placeholder={say('Section B, hostel 4, ran the finance club')} {...bind('note')} />
    </>
  );
}
