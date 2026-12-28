'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Ban, CheckCircle2, Flag, Handshake, LogOut, MessageCircle, Plus } from 'lucide-react';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import Menu, { type MenuItem } from '@campus/ui/Menu';
import { useConfirm } from '@campus/ui/useConfirm';
import { Input, Select, Textarea } from '@campus/ui/Field';
import { EmptyState, Chip, Avatar, Banner } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { useApiQuery, useAction } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import ReportDialog from '@/components/feed/ReportDialog';
import { useMe } from '@/lib/client/me';
import { api } from '@campus/ui/client/api';
import { pluralise, timeAgo } from '@campus/core/utils';
import { exactInr } from '@campus/core/money';
import styles from '../app.module.css';

interface UserPopulated {
  _id: string;
  name: string;
  image?: string;
}

interface Bounty {
  _id: string;
  title: string;
  description: string;
  totalCost: number;
  slotsRequired: number;
  slotsFilled: UserPopulated[];
  category: 'subscription' | 'travel' | 'event' | 'other';
  status: 'open' | 'filled';
  owner: UserPopulated;
  createdAt: string;
}

const CATEGORY = { subscription: 'Subscription', travel: 'Travel', event: 'Event', other: 'Other' } as const;

export default function SyndicatePage() {
  const { me } = useMe();
  const router = useRouter();
  const [showAdd, setShowAdd] = useState(false);
  const [reporting, setReporting] = useState<string | null>(null);
  const { confirm, dialog } = useConfirm();
  const { data, loading, error, refetch } = useApiQuery<{ bounties: Bounty[] }>('/api/bounties');
  const toast = useToast();

  const claimAction = useButtonAction(async (bountyId: string) => {
    await api.patch('/api/bounties', { bountyId });
    toast.success('You are in', 'When every place is taken, you can message each other to settle up.');
    refetch();
  });
  const undo = useButtonAction(async (bounty: Bounty, mine: boolean) => {
    if (mine) await api.delete(`/api/bounties?id=${bounty._id}`);
    else await api.patch('/api/bounties', { bountyId: bounty._id, action: 'give_back' });
    toast.success(mine ? 'Called off' : 'You are out');
    refetch();
  });

  const choices = (bounty: Bounty, mine: boolean, isIn: boolean): MenuItem[] => {
    const others = bounty.slotsFilled.filter((person) => person._id !== me?.id);
    const leave = async () => {
      const sure = await confirm(mine
        ? { title: 'Call off this split?', body: others.length ? `It is taken down, and ${pluralise(others.length, 'person', 'people')} who took a place will hear about it.` : 'It is taken down.', confirmLabel: 'Call it off', cancelLabel: 'Keep it', destructive: true }
        : { title: 'Give up your place?', body: `It opens up for someone else, and ${bounty.owner.name} will hear about it.`, confirmLabel: 'Give it up', cancelLabel: 'Stay in' });
      if (sure) await undo.run(bounty, mine);
    };
    return [
      ...(isIn && bounty.status === 'filled' ? others.map((person) => ({ label: `Message ${person.name}`, icon: <MessageCircle size={15} />, onSelect: () => router.push(`/messages?peer=${person._id}`) })) : []),
      ...(mine ? [{ label: 'Call it off', icon: <Ban size={15} />, danger: true, onSelect: () => void leave() }] : []),
      ...(isIn && !mine ? [{ label: 'Give up my place', icon: <LogOut size={15} />, onSelect: () => void leave() }] : []),
      ...(mine ? [] : [{ label: 'Report', icon: <Flag size={15} />, onSelect: () => setReporting(bounty._id) }]),
    ];
  };

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>The Syndicate</h2>
          <p className={styles.pageSubtitle}>
            Split a subscription, a cab to the airport, or that Goa villa. Nothing is charged here.
          </p>
        </div>
        <Button variant="primary" icon={<Plus size={16} />} onClick={() => setShowAdd(true)}>
          Propose a split
        </Button>
      </div>

      <LoadProblem error={error} />

      {loading ? (
        <div className="skeleton" style={{ height: 400 }} />
      ) : data?.bounties.length === 0 ? (
        <EmptyState
          art={<Handshake size={40} strokeWidth={1.4} />}
          title="No open splits"
          body="Name the thing, the total and how many people. Whoever wants in takes a place."
          action={<Button variant="primary" onClick={() => setShowAdd(true)}>Propose a split</Button>}
        />
      ) : (
        <div className={styles.cardGrid}>
          {data?.bounties.map((bounty) => {
            const isFilled = bounty.status === 'filled';
            const share = exactInr(Math.ceil(bounty.totalCost / bounty.slotsRequired));
            const mine = bounty.owner._id === me?.id;
            const isIn = bounty.slotsFilled.some((person) => person._id === me?.id);
            const left = bounty.slotsRequired - bounty.slotsFilled.length;

            return (
              <article key={bounty._id} className={styles.resourceCard}>
                <div className={styles.resourceTop}>
                  <Chip outline>{CATEGORY[bounty.category]}</Chip>
                  <div className="row gap-1">
                    <span className={styles.slotRole}>{timeAgo(bounty.createdAt)}</span>
                    <Menu label={`More for ${bounty.title}`} items={choices(bounty, mine, isIn)} />
                  </div>
                </div>

                <div>
                  <h3 className={styles.resourceTitle}>{bounty.title}</h3>
                  <p className={styles.slotRole}>Proposed by {mine ? 'you' : bounty.owner.name}</p>
                </div>
                {bounty.description && <p className={styles.resourceDesc}>{bounty.description}</p>}

                <div className="row gap-3 wrap">
                  <div className="row gap-1" aria-hidden>
                    {bounty.slotsFilled.map((person) => (
                      <Avatar key={person._id} name={person.name} image={person.image} seed={person._id} size={26} />
                    ))}
                    {Array.from({ length: left }, (_, index) => <span key={index} className={styles.emptyPlace} />)}
                  </div>
                  <span className={styles.slotRole}>{isFilled ? 'Everyone found' : `${pluralise(left, 'place')} left of ${bounty.slotsRequired}`}</span>
                </div>

                <div className={styles.resourceFoot}>
                  <div>
                    <strong data-numeric>{share} each</strong>
                    <div className={styles.slotRole}>of {exactInr(bounty.totalCost)}</div>
                  </div>
                  {isIn ? (
                    <Chip tone="teal" icon={<CheckCircle2 size={12} />}>You are in</Chip>
                  ) : isFilled ? (
                    <Chip>Full</Chip>
                  ) : (
                    <Button size="sm" loading={claimAction.pending} onClick={() => claimAction.run(bounty._id)}>
                      Take a place
                    </Button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showAdd && (
        <CreateBountyDialog onClose={() => setShowAdd(false)} onDone={() => { setShowAdd(false); refetch(); }} />
      )}
      {reporting && (
        <ReportDialog target={{ type: 'split', id: reporting }} onClose={() => setReporting(null)} onDone={() => { setReporting(null); toast.success('Reported', 'A moderator will look at it.'); }} />
      )}
      {dialog}
    </>
  );
}

function CreateBountyDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [totalCost, setTotalCost] = useState('');
  const [slotsRequired, setSlotsRequired] = useState('4');
  const [category, setCategory] = useState<'subscription' | 'travel' | 'event' | 'other'>('subscription');

  const submit = useAction(async () => {
    await api.post('/api/bounties', {
      title: title.trim(),
      description: description.trim(),
      totalCost: parseInt(totalCost, 10),
      slotsRequired: parseInt(slotsRequired, 10),
      category,
    });
    toast.success('Posted', 'You have the first place.');
    onDone();
  });

  const canSubmit = title && totalCost && parseInt(slotsRequired, 10) >= 2;

  return (
    <Dialog
      open
      onClose={onClose}
      title="Propose a split"
      description="You have the first place. When all are taken, message each other to settle up. Nothing is charged here."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submit.pending}>Cancel</Button>
          <Button variant="primary" onClick={() => submit.run()} loading={submit.pending} disabled={!canSubmit}>
            Propose
          </Button>
        </>
      }
    >
      {submit.error && <Banner variant="danger">{submit.error}</Banner>}

      <Input label="What are you splitting?" placeholder="Mint + Economist annual subscription" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />

      <div className={styles.checkGrid}>
        <Input label="Total cost (₹)" type="number" inputMode="numeric" placeholder="6000" value={totalCost} onChange={(e) => setTotalCost(e.target.value)} />
        <Select label="People, with you" value={slotsRequired} onChange={(e) => setSlotsRequired(e.target.value)} options={['2','3','4','5','6','7','8'].map(v => ({ value: v, label: v }))} />
      </div>

      <Select
        label="Category"
        value={category}
        onChange={(e) => setCategory(e.target.value as Bounty['category'])}
        options={[
          { value: 'subscription', label: 'Subscription (news, prep)' },
          { value: 'travel', label: 'Travel (cab, train, stay)' },
          { value: 'event', label: 'Event tickets' },
          { value: 'other', label: 'Other' }
        ]}
      />

      <Textarea
        label="Details"
        placeholder="What is included, when you need the money by, and how to pay you."
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        rows={3}
        optional
      />
    </Dialog>
  );
}
