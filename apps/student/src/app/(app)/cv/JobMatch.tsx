'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Plus, Sparkles } from 'lucide-react';
import type { JobMatch as Match, MatchTerm } from '@campus/core/cv/match';
import Button from '@campus/ui/Button';
import { Banner, Chip } from '@campus/ui/Display';
import { Textarea } from '@campus/ui/Field';
import Markdown from '@campus/ui/Markdown';
import { api, errorMessage } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import AiAllowance from '@/components/ai/AiAllowance';
import AiPermission from '@/components/ai/AiPermission';
import FlagAnswer from '@/components/ai/FlagAnswer';
import { readTextStream } from '@/lib/client/stream';
import styles from './cv.module.css';

/** Holds a version against a job description, and offers a second opinion from the AI. */
export default function JobMatch({ id, stale }: { id: string; stale: boolean }) {
  const [advert, setAdvert] = useState('');
  const [match, setMatch] = useState<Match | null>(null);
  const compare = useAction(async () => setMatch(await api.post<Match>(`/api/cv/versions/${id}/match`, { advert })));
  return (
    <section className={styles.section} aria-labelledby="match">
      <div>
        <h3 className={styles.title} id="match">Compare with a job</h3>
        <p className={styles.note}>Paste the job description. It is not kept.</p>
      </div>
      <Textarea aria-label="Job description" rows={5} value={advert} onChange={(event) => setAdvert(event.target.value)} error={compare.fieldErrors.advert ?? compare.error ?? undefined} />
      <div><Button size="sm" variant="secondary" onClick={() => compare.run()} loading={compare.pending} disabled={!advert.trim() || stale}>Compare</Button></div>
      {match && <Result match={match} />}
      <Advice id={id} advert={advert} stale={stale} />
    </section>
  );
}

function Result({ match }: { match: Match }) {
  if (match.terms.length === 0) return <p className={styles.note} role="status">This advert has no skills we recognise. Read it closely instead.</p>;
  const missing = match.terms.filter((term) => !term.found);
  return (
    <div className="stack gap-3">
      <p className={styles.note} role="status">Your CV has {match.found} of the {match.terms.length} things this advert leans on.{match.years && ` It asks for ${match.years}.`}</p>
      <Terms label="On your CV" terms={match.terms.filter((term) => term.found)} />
      <Terms label="Not on your CV" terms={missing} />
      {missing.length > 0 && <p className={styles.note}>If you have done one of these, say so in its own words. If you have not, leave it out: they will ask.</p>}
    </div>
  );
}

function Terms({ label, terms }: { label: string; terms: MatchTerm[] }) {
  if (terms.length === 0) return null;
  return (
    <div className="stack gap-2">
      <h4 className={styles.entryTitle}>{label}</h4>
      <ul className={styles.terms} aria-label={label}>{terms.map(({ term, found }) => <li key={term}><Chip tone={found ? 'teal' : 'slate'} icon={found ? <Check size={11} aria-hidden /> : <Plus size={11} aria-hidden />}>{term}</Chip></li>)}</ul>
    </div>
  );
}

function Advice({ id, advert, stale }: { id: string; advert: string; stale: boolean }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const ask = async () => {
    stop.current = new AbortController();
    setBusy(true); setError(''); setText('');
    try {
      const response = await fetch('/api/ai/cv', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: id, advert }), signal: stop.current.signal });
      await readTextStream(response, setText);
    } catch (caught) {
      if (!(caught instanceof DOMException && caught.name === 'AbortError')) setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="stack gap-3" style={{ borderTop: '1px solid var(--line)', paddingTop: 'var(--s-3)' }}>
      <p className={styles.note}>Or ask the AI for rewrites. It is sent what is on this version, without your name or contact details.</p>
      <AiPermission>
        <AiAllowance />
        <div><Button size="sm" variant="secondary" icon={<Sparkles size={14} />} onClick={ask} loading={busy} disabled={stale}>Ask the AI</Button></div>
      </AiPermission>
      {error && <Banner variant="danger">{error}</Banner>}
      {text && <div aria-live="polite" style={{ fontSize: 'var(--t-sm)' }}><Markdown>{text}</Markdown></div>}
      {text && !busy && <div><FlagAnswer answer={text} /></div>}
    </div>
  );
}
