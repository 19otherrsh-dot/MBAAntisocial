'use client';

import { useState } from 'react';
import { Download, KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import Dialog from '../Dialog';
import Button from '../Button';
import { Input } from '../Field';
import { Banner } from '../Display';
import { useToast } from '../Toast';
import LoadProblem from '../LoadProblem';
import { useAction, useApiQuery } from '../client/hooks';
import { api } from '../client/api';
import { APPS, CURRENT_APP } from '@campus/core/apps';
import { formatDate } from '@campus/core/utils';
import styles from './security.module.css';

export interface TwoFactorState {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesLeft: number;
  required: boolean;
  verified: boolean;
  stepUpHours: number;
}

/** How this app signs someone out. Theirs is already over on the server by then. */
type Leave = (callbackUrl: string) => Promise<void>;

type Flow = null | 'setup' | 'regenerate' | 'disable' | 'signout';

/**
 * Profile → Security: two-step verification and "sign out everywhere".
 * Optional for everyone; required for moderators and admins before they can
 * use their tools.
 */
export default function SecuritySettings({ leave }: { leave: Leave }) {
  const { data, error, refetch } = useApiQuery<TwoFactorState>('/api/me/two-factor');
  const [flow, setFlow] = useState<Flow>(null);
  const close = () => {
    setFlow(null);
    refetch();
  };

  return (
    <section className={styles.settingsGroup} id="security">
      <div>
        <h3 className={styles.settingsTitle}>Security</h3>
        <p className={styles.settingsHint}>
          Two-step verification asks for a code from an authenticator app (Google Authenticator,
          Microsoft Authenticator, 1Password) before sensitive work.
          {data?.required && ' Your role needs it on to use the admin and moderation tools.'}
        </p>
      </div>

      {!data && <LoadProblem error={error} />}
      {data && (
        <p className={styles.status}>
          <ShieldCheck size={16} aria-hidden />
          {data.enabled ? (
            <>
              <span className={styles.on}>Two-step verification is on</span>· since{' '}
              {formatDate(data.enabledAt!)} · {data.recoveryCodesLeft} recovery codes left
            </>
          ) : (
            'Two-step verification is off'
          )}
        </p>
      )}

      {data && data.enabled && data.recoveryCodesLeft <= 2 && (
        <Banner variant="warning">Few recovery codes left. Make a new set and keep it somewhere safe.</Banner>
      )}

      <div className="row gap-3 wrap">
        {data && !data.enabled && (
          <Button icon={<ShieldCheck size={16} />} onClick={() => setFlow('setup')}>
            Set up two-step verification
          </Button>
        )}
        {data?.enabled && (
          <>
            <Button variant="secondary" icon={<KeyRound size={16} />} onClick={() => setFlow('regenerate')}>
              New recovery codes
            </Button>
            <Button variant="ghost" onClick={() => setFlow('disable')}>
              Turn off
            </Button>
          </>
        )}
        <Button variant="secondary" icon={<LogOut size={16} />} onClick={() => setFlow('signout')}>
          Sign out everywhere
        </Button>
      </div>

      {flow === 'setup' && <SetupDialog onClose={close} />}
      {(flow === 'regenerate' || flow === 'disable') && (
        <CodeActionDialog action={flow} required={Boolean(data?.required)} onClose={close} />
      )}
      {flow === 'signout' && <SignOutEverywhereDialog leave={leave} onClose={() => setFlow(null)} />}
    </section>
  );
}

function SetupDialog({ onClose }: { onClose: () => void }) {
  const [enrollment, setEnrollment] = useState<{ qr: string; manualKey: string } | null>(null);
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const toast = useToast();

  const begin = useAction(async () => {
    setEnrollment(await api.post<{ qr: string; manualKey: string }>('/api/me/two-factor', { action: 'begin' }));
  });
  const confirm = useAction(async () => {
    const result = await api.post<{ recoveryCodes: string[] }>('/api/me/two-factor', { action: 'confirm', code });
    setCodes(result.recoveryCodes);
    toast.success('Two-step verification is on');
  });

  if (codes) return <RecoveryCodesDialog codes={codes} onClose={onClose} />;

  return (
    <Dialog
      open
      onClose={onClose}
      title="Set up two-step verification"
      description="Scan the code with your authenticator app, then enter the six digits it shows."
      footer={
        enrollment ? (
          <>
            <Button variant="ghost" onClick={onClose} disabled={confirm.pending}>
              Cancel
            </Button>
            <Button onClick={() => confirm.run()} loading={confirm.pending} disabled={code.trim().length < 6}>
              Turn on
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => begin.run()} loading={begin.pending}>
              Show my code
            </Button>
          </>
        )
      }
    >
      {begin.error && <Banner variant="danger">{begin.error}</Banner>}
      {confirm.error && <Banner variant="danger">{confirm.error}</Banner>}
      {enrollment ? (
        <>
          {/* A data: URL made on the server; next/image adds nothing for it. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.qr} src={enrollment.qr} alt="QR code for your authenticator app" />
          <p className={styles.settingsHint}>Can’t scan? Type this key into the app instead:</p>
          <p className={styles.key} aria-label="Setup key">
            {enrollment.manualKey}
          </p>
          <Input
            label="Six-digit code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
        </>
      ) : (
        <p className={styles.settingsHint}>
          You’ll need an authenticator app on your phone. Afterwards you get ten recovery codes for when
          the phone isn’t to hand — keep them somewhere safe.
        </p>
      )}
    </Dialog>
  );
}

function RecoveryCodesDialog({ codes, onClose }: { codes: string[]; onClose: () => void }) {
  const download = () => {
    const text = `${APPS[CURRENT_APP].name} recovery codes\nEach works once.\n\n${codes.join('\n')}\n`;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: 'recovery-codes.txt' });
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title="Save your recovery codes"
      description="Each code works once, in place of an app code. This is the only time they are shown."
      footer={
        <>
          <Button variant="secondary" icon={<Download size={16} />} onClick={download}>
            Download
          </Button>
          <Button onClick={onClose}>I’ve saved them</Button>
        </>
      }
    >
      <ul className={styles.codes} aria-label="Recovery codes">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
    </Dialog>
  );
}

function CodeActionDialog({
  action,
  required,
  onClose,
}: {
  action: 'regenerate' | 'disable';
  required: boolean;
  onClose: () => void;
}) {
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const toast = useToast();
  const run = useAction(async () => {
    const result = await api.post<{ recoveryCodes?: string[] }>('/api/me/two-factor', { action, code });
    if (result.recoveryCodes) setCodes(result.recoveryCodes);
    else {
      toast.info('Two-step verification is off');
      onClose();
    }
  });

  if (codes) return <RecoveryCodesDialog codes={codes} onClose={onClose} />;

  return (
    <Dialog
      open
      onClose={onClose}
      title={action === 'disable' ? 'Turn off two-step verification?' : 'Make new recovery codes?'}
      description={
        action === 'disable'
          ? 'Enter a code from your app to confirm.'
          : 'Your old recovery codes stop working. Enter a code from your app to confirm.'
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={run.pending}>
            Cancel
          </Button>
          <Button
            variant={action === 'disable' ? 'danger' : 'primary'}
            onClick={() => run.run()}
            loading={run.pending}
            disabled={code.trim().length < 6}
          >
            {action === 'disable' ? 'Turn off' : 'Make new codes'}
          </Button>
        </>
      }
    >
      {action === 'disable' && required && (
        <Banner variant="warning">Your role needs two-step verification. Without it, the admin and moderation tools lock.</Banner>
      )}
      {run.error && <Banner variant="danger">{run.error}</Banner>}
      <Input
        label="Code from your app, or a recovery code"
        autoComplete="one-time-code"
        value={code}
        onChange={(event) => setCode(event.target.value)}
      />
    </Dialog>
  );
}

function SignOutEverywhereDialog({ leave, onClose }: { leave: Leave; onClose: () => void }) {
  const run = useAction(async () => {
    await api.delete('/api/me/sessions');
    await leave('/login?error=signed_out_everywhere');
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title="Sign out everywhere?"
      description="Every device signed in to your account is signed out, this one included. Use it if a phone or laptop goes missing."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={run.pending}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => run.run()} loading={run.pending}>
            Sign out everywhere
          </Button>
        </>
      }
    >
      {run.error && <Banner variant="danger">{run.error}</Banner>}
    </Dialog>
  );
}
