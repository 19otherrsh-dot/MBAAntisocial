'use client';

import type { UploadPermit } from '@campus/core/uploads/service';
import { endingOf, refusal, type UploadKind } from '@campus/core/uploads/kinds';
import { api } from './api';

/** Sends a file straight to the file store, and has our server check that it arrived. Gives back its id. Works in any app with the upload routes. */
export async function sendFile(kind: UploadKind, file: File): Promise<string> {
  const no = refusal(kind, file);
  if (no) throw new Error(no);
  const { id, url, fields } = await api.post<UploadPermit>('/api/uploads', { kind, name: file.name, bytes: file.size });
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  form.append('file', file, `file.${endingOf(file.name)}`);
  const sent = await fetch(url, { method: 'POST', body: form }).catch(() => null);
  if (!sent?.ok) throw new Error(sent ? 'The file was not accepted. Is it what its name says?' : 'The connection dropped. Try again.');
  await api.post(`/api/uploads/${id}`);
  return id;
}
