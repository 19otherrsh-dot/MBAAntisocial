'use client';

import { useState } from 'react';
import Link from 'next/link';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Input, Select, Switch, Textarea } from '@campus/ui/Field';
import { Banner } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { useAction } from '@campus/ui/client/hooks';
import { api } from '@campus/ui/client/api';
import {
  ROUND_TYPE_META,
  ROLE_TRACK_META,
  QUESTION_DIFFICULTIES,
  QUESTION_DIFFICULTY_META,
  type RoundType,
  type RoleTrack,
  type QuestionDifficulty,
} from '@campus/core/constants';
import { cn, toDateTimeLocalValue } from '@campus/core/utils';
import styles from '../app.module.css';
import { offered, usePortal } from '@/lib/client/portal';

export default function AddQuestionDialog({
  open,
  defaultCompany,
  onClose,
  onDone,
}: {
  open: boolean;
  defaultCompany: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const portal = usePortal();
  const toast = useToast();

  const [company, setCompany] = useState(defaultCompany);
  const [role, setRole] = useState('');
  // Worked out as it is drawn, because the account, and so the field, may still be loading.
  const [chosenTrack, setTrack] = useState<RoleTrack | null>(null);
  const track = chosenTrack ?? portal.tracks[0];
  const [chosenRound, setRoundType] = useState<RoundType | null>(null);
  const roundType = chosenRound ?? portal.rounds[0];
  const [question, setQuestion] = useState('');
  const [guidance, setGuidance] = useState('');
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>('standard');
  const [askedAt, setAskedAt] = useState(() => toDateTimeLocalValue(new Date()).slice(0, 10));
  const [anonymous, setAnonymous] = useState(false);

  const create = useAction(async () => {
    await api.post('/api/questions', {
      company: company.trim(),
      role: role.trim(),
      track,
      roundType,
      question: question.trim(),
      guidance: guidance.trim(),
      difficulty,
      tags: [],
      askedAt: new Date(askedAt).toISOString(),
      anonymous,
    });

    toast.success('Logged', 'Thanks — that one outlives you.');
    setQuestion('');
    setGuidance('');
    onDone();
  });

  if (!open) return null;

  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title="Log an interview question"
      description="Something a panel actually asked you. Second-hand rumours are worse than nothing."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={create.pending}>
            Cancel
          </Button>
          <Button
            onClick={() => create.run()}
            loading={create.pending}
            disabled={!company.trim() || question.trim().length < 8}
          >
            Log it
          </Button>
        </>
      }
    >
      {create.error && <Banner variant="danger">{create.error}</Banner>}

      <Banner variant="warning">
        Logging this from your{' '}
        <Link href="/pipeline" style={{ textDecoration: 'underline' }}>
          pipeline
        </Link>{' '}
        instead marks it first-hand, which is what readers filter on. This form is for rounds you
        never tracked.
      </Banner>

      <div className={styles.checkGrid}>
        <Input
          label="Company"
          placeholder={portal.examples.employer}
          value={company}
          onChange={(event) => setCompany(event.target.value)}
          maxLength={120}
          autoFocus
        />
        <Input
          label="Role"
          placeholder={portal.examples.role}
          value={role}
          onChange={(event) => setRole(event.target.value)}
          maxLength={120}
          optional
        />
      </div>

      <div className={styles.checkGrid}>
        <Select
          label="Round"
          value={roundType}
          onChange={(event) => setRoundType(event.target.value as RoundType)}
          options={offered(portal.rounds, ROUND_TYPE_META)}
        />
        <Select
          label="Track"
          value={track}
          onChange={(event) => setTrack(event.target.value as RoleTrack)}
          options={offered(portal.tracks, ROLE_TRACK_META)}
        />
      </div>

      <Textarea
        label="The question"
        placeholder="Size the market for electric two-wheelers in tier-two Indian cities."
        value={question}
        onChange={(event) => setQuestion(event.target.value)}
        maxLength={1000}
        showCount
        rows={3}
      />

      <Textarea
        label="What you wish you had said"
        placeholder="I went straight to numbers. They wanted the segmentation logic first — households, then two-wheeler penetration, then the electric share."
        value={guidance}
        onChange={(event) => setGuidance(event.target.value)}
        maxLength={2000}
        rows={3}
        optional
      />

      <div className={styles.checkGrid}>
        <div>
          <span
            style={{
              fontSize: 'var(--t-sm)',
              fontWeight: 'calc(560 + var(--heavier))',
              display: 'block',
              marginBottom: 'var(--s-2)',
            }}
          >
            How hard was it
          </span>
          <div className="row gap-2 wrap">
            {QUESTION_DIFFICULTIES.map((level) => (
              <button
                key={level}
                type="button"
                aria-pressed={difficulty === level}
                className={cn(styles.checkTile, difficulty === level && styles.checkTileActive)}
                style={{ flex: '0 0 auto' }}
                onClick={() => setDifficulty(level)}
              >
                {QUESTION_DIFFICULTY_META[level].label}
              </button>
            ))}
          </div>
        </div>

        <Input
          label="When were you asked"
          type="date"
          value={askedAt}
          onChange={(event) => setAskedAt(event.target.value)}
          hint="The season matters — patterns drift."
        />
      </div>

      <Switch
        label="Post without my name"
        hint="Your name is shown by default. That attribution is what makes this more trustworthy than a forum thread."
        checked={anonymous}
        onChange={setAnonymous}
      />
    </Dialog>
  );
}
