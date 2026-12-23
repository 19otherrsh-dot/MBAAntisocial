'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import Head from '../office/Head';
import EventForm from './EventForm';
import { emptyDraft } from './form';

export default function NewEvent() {
  const router = useRouter();
  const toast = useToast();
  const [draft] = useState(() => emptyDraft());
  return (
    <>
      <Head title="New event" body="Saved as a draft first. Nobody sees it until you publish it." />
      <EventForm
        initial={draft}
        label="Save as a draft"
        save={async (event) => {
          const { id } = await api.post<{ id: string }>('/api/organise/events', event);
          toast.success('Draft saved');
          router.push(`/organise/${id}`);
        }}
      />
    </>
  );
}
