'use client';

import { useState } from 'react';
import { Search } from 'lucide-react';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { Input } from '@campus/ui/Field';
import { useApiQuery, useDebounced } from '@campus/ui/client/hooks';
import styles from '@/app/(app)/app.module.css';

export interface Picked {
  id: string;
  name: string;
  detail: string;
}

/** Finding one of the college's members by name. */
export default function PersonPicker({ label, value, onChange }: { label: string; value: Picked | null; onChange: (person: Picked | null) => void }) {
  const [q, setQ] = useState('');
  const typed = useDebounced(q.trim());
  const { data, error } = useApiQuery<{ people: Picked[] }>(typed.length > 1 && !value ? '/api/office/people' : null, { q: typed });
  if (value) return <div className="row gap-3 wrap"><span>{value.name} <span className={styles.hint}>{value.detail}</span></span><Button size="sm" variant="ghost" onClick={() => onChange(null)}>Change</Button></div>;
  return (
    <div className={styles.stack} style={{ gap: 'var(--s-2)' }}>
      <Input label={label} type="search" autoComplete="off" icon={<Search size={15} />} placeholder="Start typing a name" value={q} onChange={(event) => setQ(event.target.value)} />
      {!data && <LoadProblem error={error} />}
      <div role="status" className={styles.hint}>{data?.people.length === 0 ? 'Nobody by that name has joined.' : ''}</div>
      {data?.people.map((person) => <Button key={person.id} variant="secondary" fullWidth onClick={() => onChange(person)}>{person.name}{person.detail && `, ${person.detail}`}</Button>)}
    </div>
  );
}
