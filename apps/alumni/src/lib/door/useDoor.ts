'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiClientError, errorMessage } from '@campus/ui/client/api';
import { noteFor, withNotes, type Guest, type List, type Note } from './list';
import { forgetOld, loadDoor, saveList, saveNote } from './store';

const EVERY = 20_000;
/** What to do about not getting through: nothing, enter a code, or stop, because this is no longer theirs to do. */
export type Trouble = { kind: 'signal' | 'code' | 'refused'; message: string } | null;

const troubleFrom = (error: unknown): NonNullable<Trouble> => {
  if (!(error instanceof ApiClientError) || error.unreachable || error.status >= 500 || error.status === 429) return { kind: 'signal', message: '' };
  return { kind: error.code.startsWith('two_factor') ? 'code' : 'refused', message: errorMessage(error) };
};

/** The door's state: works from the phone, and keeps the college up to date whenever it can. */
export function useDoor(event: string) {
  const [list, setList] = useState<List | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [trouble, setTrouble] = useState<Trouble>(null);
  const [stored, setStored] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const latest = useRef<Note[]>([]);
  const busy = useRef(false);
  const remember = useCallback((next: Note[]) => {
    latest.current = next;
    setNotes(next);
  }, []);

  const sync = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const path = `/api/organise/events/${event}/door`;
    const sent = latest.current;
    try {
      const fresh = sent.length ? await api.post<List>(path, { entries: sent.map(({ person, in: isIn, at }) => ({ id: person, in: isIn, at })) }) : await api.get<List>(path);
      const left = latest.current.filter((note) => !sent.some((each) => each.person === note.person && each.at === note.at));
      setList(fresh);
      remember(left);
      setTrouble(null);
      await saveList(fresh, sent).catch(() => setStored(false));
    } catch (error) {
      setTrouble(troubleFrom(error));
    } finally {
      busy.current = false;
    }
  }, [event, remember]);

  useEffect(() => {
    let here = true;
    void (async () => {
      try {
        await forgetOld();
        const kept = await loadDoor(event);
        if (!here) return;
        setList(kept.list);
        remember(kept.notes);
      } catch {
        // Private browsing, usually. It works while the page is open, and says so.
        if (here) setStored(false);
      }
      await sync();
      if (here) setLoaded(true);
    })();
    const again = () => document.visibilityState === 'visible' && void sync();
    const timer = setInterval(again, EVERY);
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', again);
    return () => {
      here = false;
      clearInterval(timer);
      window.removeEventListener('online', again);
      document.removeEventListener('visibilitychange', again);
    };
  }, [event, remember, sync]);

  const people = useMemo(() => withNotes(list?.people ?? [], notes), [list, notes]);
  const mark = useCallback(async (guest: Guest, isIn: boolean) => {
    const note = noteFor(guest, isIn);
    remember([...latest.current.filter((each) => each.person !== guest.id), note]);
    await saveNote(event, note).catch(() => setStored(false));
    void sync();
  }, [event, remember, sync]);

  return { event: list?.event ?? null, people, unsent: notes.length, trouble, stored, loaded, mark, sync };
}
