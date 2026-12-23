import type { List, Note } from './list';

/** Where a phone at the door keeps its list and its notes, so that neither is lost if the page is closed. */
const NAME = 'door';

const wait = <T,>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

function opened(): Promise<IDBDatabase> {
  const request = indexedDB.open(NAME, 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('lists', { keyPath: 'event.id' });
    // One entry a person, so two tabs add to each other's notes and cannot wipe them out.
    request.result.createObjectStore('notes', { keyPath: ['event', 'person'] });
  };
  return wait(request);
}

/** One piece of work, done when it is safely on the phone. */
async function using<T>(mode: IDBTransactionMode, work: (lists: IDBObjectStore, notes: IDBObjectStore) => Promise<T>): Promise<T> {
  const db = await opened();
  try {
    const transaction = db.transaction(['lists', 'notes'], mode);
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = transaction.onerror = () => reject(transaction.error);
    });
    const result = await work(transaction.objectStore('lists'), transaction.objectStore('notes'));
    await done;
    return result;
  } finally {
    db.close();
  }
}

type Stored = Note & { event: string };
const allOf = (event: string) => IDBKeyRange.bound([event], [event, []]);

export const loadDoor = (event: string): Promise<{ list: List | null; notes: Note[] }> =>
  using('readonly', async (lists, notes) => {
    const [list, stored] = await Promise.all([wait<List | undefined>(lists.get(event)), wait<Stored[]>(notes.getAll(allOf(event)))]);
    return { list: list ?? null, notes: stored.map(({ person, in: isIn, at }) => ({ person, in: isIn, at })) };
  });

export const saveNote = (event: string, note: Note): Promise<void> => using('readwrite', async (_, notes) => void (await wait(notes.put({ ...note, event }))));

/** A fresh list, and the notes it already takes in. One changed while they were being sent is kept, to go next time. */
export const saveList = (list: List, sent: readonly Note[]): Promise<Note[]> =>
  using('readwrite', async (lists, notes) => {
    const event = list.event.id;
    await wait(lists.put(list));
    for (const note of sent) {
      const now = await wait<Stored | undefined>(notes.get([event, note.person]));
      if (now?.at === note.at) await wait(notes.delete([event, note.person]));
    }
    return wait<Stored[]>(notes.getAll(allOf(event)));
  });

/** Names are kept for the day, and no longer. */
export const forgetOld = (now = new Date()): Promise<void> =>
  using('readwrite', async (lists, notes) => {
    for (const { event } of await wait<List[]>(lists.getAll())) {
      if (new Date(event.forgetAt) > now) continue;
      await wait(lists.delete(event.id));
      await wait(notes.delete(allOf(event.id)));
    }
  });

export const forgetDoors = async (): Promise<void> => {
  if ('indexedDB' in window) await using('readwrite', async (lists, notes) => void (await Promise.all([wait(lists.clear()), wait(notes.clear())])));
};
