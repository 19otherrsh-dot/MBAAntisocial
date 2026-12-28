'use client';

import { WHY_MAX } from '@campus/core/moderation/limits';
import type { OwnHiding } from '@campus/core/moderation/hidings';
import { formatDate } from '@campus/core/utils';
import Button from '../Button';
import { Banner } from '../Display';
import { Textarea } from '../Field';
import LoadProblem from '../LoadProblem';
import { api } from '../client/api';
import { useAction, useApiQuery } from '../client/hooks';
import { useDraft } from '../client/useDraft';
import styles from './moderation.module.css';

/** What someone sees when moderators have hidden something of theirs: what, why, and a way to ask for a second look. */
export default function HiddenNotice({ id, heading: Heading = 'h2' }: { id: string; heading?: 'h1' | 'h2' }) {
  const path = `/api/hidden/${id}`;
  const { data, error, mutate } = useApiQuery<OwnHiding>(path);
  if (!data) return error ? <LoadProblem error={error} /> : <div className="skeleton" style={{ height: 320 }} />;
  const { thing, reason, message, hiddenAt, text, backAt, final } = data;
  return (
    <div className={styles.page}>
      <div>
        <Heading className={styles.title}>Your {thing} {backAt ? 'is back' : 'is hidden'}</Heading>
        <p className={styles.lead}>
          {backAt
            ? `A moderator looked at it again on ${formatDate(backAt)} and put it back. Everyone who could see it before can see it now.`
            : `Since ${formatDate(hiddenAt)}, only you and the moderators can see it.`}
        </p>
      </div>
      <section className={styles.card} aria-label={`Your ${thing}`}>
        {/* What is replaced when it is hidden is not theirs to read any more. */}
        {!final && <p className={styles.words}>{text ?? 'You have deleted it since.'}</p>}
        <dl className={styles.facts}>
          <dt>Why</dt><dd>{reason}</dd>
          {message && <><dt>A moderator says</dt><dd>{message}</dd></>}
        </dl>
      </section>
      {!backAt && <NextStep hiding={data} onAsk={async (why) => { const now = await api.post<OwnHiding>(path, { why }); mutate(() => now); }} />}
    </div>
  );
}

function NextStep({ hiding, onAsk }: { hiding: OwnHiding; onAsk: (why: string) => Promise<void> }) {
  const [why, setWhy] = useDraft(`second-look:${hiding.id}`);
  const ask = useAction(async () => {
    await onAsk(why);
    setWhy('');
  });
  if (hiding.stands) {
    return (
      <Banner variant="info" title={`Looked at again on ${formatDate(hiding.stands.at)}, and it stays hidden`}>
        {hiding.stands.message && <p>{hiding.stands.message}</p>}
        That is the final word on it here. If something is still wrong, speak to someone at your college.
      </Banner>
    );
  }
  if (hiding.asked && hiding.waiting) return <Banner variant="info" title="Someone will look at it again">You asked on {formatDate(hiding.asked.at)}. The answer comes as a notification.</Banner>;
  if (!hiding.canAsk) return hiding.final ? <p className={styles.hint}>This one cannot be put back. You can write a new one.</p> : null;
  return (
    <form
      className={styles.card}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void ask.run();
      }}
    >
      {ask.error && !ask.fieldErrors.why && <Banner variant="danger">{ask.error}</Banner>}
      <Textarea
        label="Think this is wrong?"
        hint="Say why it should be put back. You can ask once, and a person reads it."
        value={why} error={ask.fieldErrors.why}
        onChange={(event) => setWhy(event.target.value)}
        maxLength={WHY_MAX} showCount rows={4}
      />
      <div><Button type="submit" loading={ask.pending} disabled={!why.trim()}>Ask for a second look</Button></div>
    </form>
  );
}
