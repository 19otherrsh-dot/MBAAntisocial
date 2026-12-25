'use client';

import { useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import Button from '../Button';
import ButtonLink from '../ButtonLink';
import Dialog from '../Dialog';
import { Banner } from '../Display';
import { Checkbox, Input } from '../Field';
import { api } from '../client/api';
import { useAction } from '../client/hooks';
import styles from './security.module.css';

interface YourDataProps {
  /** What happens to things others depend on. */
  body: string;
  /** What goes when the account does. */
  whatGoes: string;
  /** Called once the account is gone. */
  onDeleted: () => Promise<void>;
  /** Shown when a college may hold a record of its own. */
  askColleges?: { label: string; hint: string };
}

/** Taking a copy of everything, and leaving. */
export default function YourData({ body, whatGoes, onDeleted, askColleges }: YourDataProps) {
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState('');
  const [word, setWord] = useState('');
  const [ask, setAsk] = useState(false);
  const remove = useAction(async () => {
    await api.delete('/api/me', undefined, { password, confirm: word, askColleges: ask });
    await onDeleted();
  });

  return (
    <section className={styles.settingsGroup}>
      <div>
        <h3 className={styles.settingsTitle}>Your data</h3>
        <p className={styles.settingsHint}>{body}</p>
      </div>
      <div className="row gap-3 wrap">
        <ButtonLink plain href="/api/me/export" download variant="secondary" icon={<Download size={16} />}>Download my data</ButtonLink>
        <Button variant="dangerGhost" icon={<Trash2 size={16} />} onClick={() => setConfirming(true)}>Delete account</Button>
      </div>

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Delete your account?"
        description={`This cannot be undone. ${whatGoes}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(false)} disabled={remove.pending}>Keep my account</Button>
            <Button variant="danger" onClick={() => remove.run()} loading={remove.pending} disabled={!password || word !== 'DELETE'}>Delete forever</Button>
          </>
        }
      >
        {remove.error && !remove.fieldErrors.password && <Banner variant="danger">{remove.error}</Banner>}
        <Input label="Password" type="password" autoComplete="current-password" hint="If you only ever sign in with Google or Microsoft, set one first with “Forgot password?” on the sign-in page." value={password} onChange={(event) => setPassword(event.target.value)} error={remove.fieldErrors.password} />
        <Input label='Type "DELETE" to confirm' value={word} onChange={(event) => setWord(event.target.value)} autoComplete="off" />
        {askColleges && <Checkbox checked={ask} onChange={setAsk} label={askColleges.label} hint={askColleges.hint} />}
      </Dialog>
    </section>
  );
}
