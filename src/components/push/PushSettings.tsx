'use client';

import { useCallback, useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import Button from '@/components/ui/Button';
import { Switch } from '@/components/ui/Field';
import { Banner } from '@/components/ui/Display';
import { useToast } from '@/components/ui/Toast';
import { useAction, useApiQuery } from '@/lib/client/hooks';
import { useMe } from '@/lib/client/me';
import { api } from '@/lib/client/api';
import { isPushOn, pushSupport, turnPushOff, turnPushOn, type PushSupport } from '@/lib/client/push';

interface PushState {
  available: boolean;
  publicKey: string | null;
  devices: Array<{ _id: string; label: string; addedAt: string }>;
}

const HELP: Record<Exclude<PushSupport, 'ready'>, string> = {
  install_first:
    'On an iPhone or iPad, add this site to your home screen first: tap Share, then “Add to Home Screen”. Open it from there and come back to this switch.',
  blocked: 'Notifications are blocked for this site. Allow them in your browser’s site settings, then reload.',
  unsupported: 'This browser cannot show notifications. Chrome, Edge, Firefox, and Safari can.',
};

/** Turns notifications on or off for the device in hand. */
export default function PushSettings() {
  const { me } = useMe();
  const toast = useToast();
  const { data, refetch } = useApiQuery<PushState>('/api/me/push');
  const [device, setDevice] = useState<{ support: PushSupport; on: boolean } | null>(null);
  const userId = me?.id;

  const inspect = useCallback(async () => {
    if (userId) setDevice({ support: pushSupport(), on: await isPushOn(userId) });
  }, [userId]);

  useEffect(() => {
    let live = true;
    if (userId) {
      void isPushOn(userId)
        .catch(() => false)
        .then((on) => live && setDevice({ support: pushSupport(), on }));
    }
    return () => {
      live = false;
    };
  }, [userId]);

  const toggle = useAction(async (on: boolean) => {
    if (on) await turnPushOn(userId!, data!.publicKey!);
    else await turnPushOff();
    await inspect();
    refetch();
  });
  const test = useAction(async () => {
    await api.post('/api/me/push/test');
    toast.success('Sent', 'It should arrive within a few seconds.');
  });

  // Nothing to offer until the institute's deployment has push set up.
  if (!data?.available || !device) return null;
  const others = data.devices.length - (device.on ? 1 : 0);

  return (
    <div className="stack gap-3">
      <Switch
        label="Notify me on this device"
        hint={
          'Sessions, rounds, deadlines, and replies, even with the app closed. Never streaks or badges.' +
          (others > 0 ? ` Also on for ${others === 1 ? 'one other device' : `${others} other devices`}.` : '')
        }
        checked={device.on}
        disabled={toggle.pending || (!device.on && device.support !== 'ready')}
        onChange={(on) => void toggle.run(on)}
      />
      {device.support !== 'ready' && !device.on && <Banner variant="info">{HELP[device.support]}</Banner>}
      {(toggle.error || test.error) && <Banner variant="danger">{toggle.error || test.error}</Banner>}
      {device.on && (
        <div>
          <Button size="sm" variant="secondary" icon={<BellRing size={14} />} loading={test.pending} onClick={() => void test.run()}>
            Send a test
          </Button>
        </div>
      )}
    </div>
  );
}
