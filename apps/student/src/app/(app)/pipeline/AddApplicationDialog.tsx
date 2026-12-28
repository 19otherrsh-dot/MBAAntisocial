'use client';

import { useState } from 'react';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Input, Select, Textarea } from '@campus/ui/Field';
import { Banner } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { useAction } from '@campus/ui/client/hooks';
import { api } from '@campus/ui/client/api';
import {
  APPLICATION_STAGES,
  APPLICATION_STAGE_META,
  APPLICATION_SOURCES,
  APPLICATION_SOURCE_META,
  ROLE_TRACK_META,
  type ApplicationStage,
  type ApplicationSource,
  type RoleTrack,
} from '@campus/core/constants';
import styles from '../app.module.css';
import { offered, usePortal } from '@/lib/client/portal';

export default function AddApplicationDialog({
  open,
  initialCompany,
  onClose,
  onDone,
}: {
  open: boolean;
  initialCompany: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const portal = usePortal();
  const toast = useToast();

  const [company, setCompany] = useState(initialCompany);
  const [role, setRole] = useState('');
  // Worked out as it is drawn, because the account, and so the field, may still be loading.
  const [chosenTrack, setTrack] = useState<RoleTrack | null>(null);
  const track = chosenTrack ?? portal.tracks[0];
  const [source, setSource] = useState<ApplicationSource>('campus');
  const [stage, setStage] = useState<ApplicationStage>('applied');
  const [notes, setNotes] = useState('');

  const create = useAction(async () => {
    await api.post('/api/applications', {
      company: company.trim(),
      role: role.trim(),
      track,
      source,
      stage,
      notes: notes.trim(),
    });
    toast.success('Tracking it', 'Add the rounds as they get scheduled.');
    setCompany('');
    setRole('');
    setNotes('');
    onDone();
  });

  if (!open) return null;

  return (
    <Dialog
      open
      onClose={onClose}
      title="Track a company"
      description="One row per company and role. Rounds go inside it."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={create.pending}>
            Cancel
          </Button>
          <Button
            onClick={() => create.run()}
            loading={create.pending}
            disabled={!company.trim() || !role.trim()}
          >
            Add to pipeline
          </Button>
        </>
      }
    >
      {create.error && <Banner variant="danger">{create.error}</Banner>}

      <Input
        label="Company"
        placeholder={portal.examples.employer}
        value={company}
        onChange={(event) => setCompany(event.target.value)}
        maxLength={120}
        autoFocus
        hint="Spelling does not matter much. We match it to the company."
      />

      <Input
        label="Role"
        placeholder={portal.examples.role}
        value={role}
        onChange={(event) => setRole(event.target.value)}
        maxLength={120}
      />

      <div className={styles.checkGrid}>
        <Select
          label="Track"
          value={track}
          onChange={(event) => setTrack(event.target.value as RoleTrack)}
          options={offered(portal.tracks, ROLE_TRACK_META, track)}
        />
        <Select
          label="Route"
          value={source}
          onChange={(event) => setSource(event.target.value as ApplicationSource)}
          options={APPLICATION_SOURCES.map((value) => ({
            value,
            label: APPLICATION_SOURCE_META[value].label,
          }))}
        />
      </div>

      <Select
        label="Where you are"
        value={stage}
        onChange={(event) => setStage(event.target.value as ApplicationStage)}
        options={APPLICATION_STAGES.filter(
          (value) => !APPLICATION_STAGE_META[value].closed
        ).map((value) => ({ value, label: APPLICATION_STAGE_META[value].label }))}
      />

      <Textarea
        label="Notes"
        placeholder="Referred by a senior. JD emphasises analytics more than the usual."
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        maxLength={2000}
        rows={2}
        optional
        hint="Private to you."
      />
    </Dialog>
  );
}
