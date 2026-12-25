'use client';

import { useState } from 'react';
import Button from '@campus/ui/Button';
import { Banner } from '@campus/ui/Display';
import styles from '@campus/ui/auth/auth.module.css';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import { useSay } from '@campus/ui/Words';

export default function Unsubscribe({ token }: { token: string }) {
  const say = useSay();
  const { data, error } = useApiQuery<{ college: string; email: string }>(token ? '/api/unsubscribe' : null, { token });
  const [done, setDone] = useState(false);
  const stop = useAction(async () => {
    await api.post(`/api/unsubscribe?token=${encodeURIComponent(token)}`);
    setDone(true);
  });
  const failure = token ? error : 'That link is not complete. Open it from the email again.';
  if (failure) return <div className={styles.formBody}><h1 className={styles.title}>{say('This link cannot be used')}</h1><p className={styles.subtitle}>{say(failure)}</p></div>;
  if (!data) return <div className={styles.formBody}><div className="skeleton" style={{ height: 160 }} /></div>;
  return (
    <div className={styles.formBody}>
      <h1 className={styles.title}>{done ? say('Done') : say('Stop these emails?')}</h1>
      <p className={styles.subtitle}>
        {done
          ? say('{college} will not send news or invitations to {email}. If you are a member you still are, and you will still get emails about your account.', data)
          : say('{college} will stop sending news and invitations to {email}.', data)}
      </p>
      {!done && (
        <div className={styles.form}>
          {stop.error && <Banner variant="danger">{say(stop.error)}</Banner>}
          <Button size="lg" fullWidth loading={stop.pending} onClick={() => stop.run()}>{say('Stop these emails')}</Button>
        </div>
      )}
    </div>
  );
}
