'use client';

import { useState } from 'react';
import type { PortalId } from '@campus/core/portals';
import type { Studies } from '@campus/core/portals/studies';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import StudiesFields from '@campus/ui/portals/StudiesFields';
import { useMe } from '@/lib/client/me';

export interface Student {
  _id: string;
  name: string;
  portal: PortalId;
  course: string;
  department: string;
  years: number;
  year: number;
}

/** Puts right what someone picked at sign-up. They cannot do it themselves, since it decides who may host. */
export default function StudiesDialog({ person, onClose, onDone }: { person: Student; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { me } = useMe();
  const [studies, setStudies] = useState<Studies | null>(person.course ? { portal: person.portal, course: person.course, department: person.department, years: person.years, year: person.year } : null);
  const save = useAction(async () => {
    await api.patch('/api/admin/users', { action: 'set_studies', userId: person._id, studies });
    toast.success('Saved', 'Recorded in the audit log.');
    onDone();
  });
  return (
    <Dialog
      open onClose={onClose} title={`What ${person.name} studies`} description="This decides which portal they see and whether they can host sessions."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={save.pending}>Cancel</Button>
          <Button onClick={() => save.run()} loading={save.pending} disabled={!studies}>Save</Button>
        </>
      }
    >
      {save.error && <Banner variant="danger">{save.error}</Banner>}
      <StudiesFields offered={me?.portals} value={studies} onChange={setStudies} errors={save.fieldErrors} />
    </Dialog>
  );
}
