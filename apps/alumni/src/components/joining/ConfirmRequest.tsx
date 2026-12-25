'use client';

import { useState } from 'react';
import Button from '@campus/ui/Button';
import { Banner } from '@campus/ui/Display';
import styles from '@campus/ui/auth/auth.module.css';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import { useSay } from '@campus/ui/Words';

/** Behind a button, because mail scanners open every link they see. */
export default function ConfirmRequest({ token }: { token: string }) {
  const say = useSay();
  const [college, setCollege] = useState('');
  const confirm = useAction(async () => setCollege((await api.post<{ college: string }>('/api/join/confirm', { token })).college));
  return (
    <div className={styles.formBody}>
      <h1 className={styles.title}>{college ? say('Your request is in') : say('Confirm your address')}</h1>
      <p className={styles.subtitle}>
        {college ? say('People from your batch and the alumni office at {college} can see it now. We will email you as soon as someone answers.', { college }) : say('One press and your request goes to your college.')}
      </p>
      {!college && (
        <div className={styles.form}>
          {confirm.error && <Banner variant="danger">{say(confirm.error)}</Banner>}
          <Button size="lg" fullWidth loading={confirm.pending} onClick={() => confirm.run()}>{say('Confirm my address')}</Button>
        </div>
      )}
    </div>
  );
}
