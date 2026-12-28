'use client';

import { useMemo, useState } from 'react';
import { VolumeX, Plus, Flag } from 'lucide-react';
import ShowMore from '@campus/ui/ShowMore';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Input, Select, Textarea } from '@campus/ui/Field';
import { EmptyState, Chip, Banner, Explain } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { nextPage, useAction, useApiQuery } from '@campus/ui/client/hooks';
import { api } from '@campus/ui/client/api';
import { REPORT_REASONS, REPORT_REASON_META, type ReportReason } from '@campus/core/constants';
import { pluralise, timeAgo } from '@campus/core/utils';
import { Row, Rows } from '@/components/rows/Rows';
import styles from '../app.module.css';

interface WhisperStat {
  targetName: string;
  targetType: 'course' | 'professor';
  avgRating: string;
  avgDifficulty: string;
  avgWorkload: string;
  count: number;
}

interface Whisper {
  _id: string;
  targetName: string;
  targetType: 'course' | 'professor';
  rating: number;
  difficulty: number;
  workload: number;
  content: string;
  createdAt: string;
}

/** Takedown route for a review that names someone and crosses a line. */
function ReportWhisperDialog({
  whisperId,
  onClose,
  onDone,
}: {
  whisperId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState<ReportReason>('harassment');
  const [detail, setDetail] = useState('');

  const submit = useAction(async () => {
    await api.post('/api/reports', {
      targetType: 'whisper',
      target: whisperId,
      reason,
      detail: detail.trim(),
    });
    onDone();
  });

  return (
    <Dialog
      open
      onClose={onClose}
      title="Report this review"
      description="A moderator on your campus reviews it. Reviews that name someone and cross into abuse get taken down."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submit.pending}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => submit.run()} loading={submit.pending}>
            Send report
          </Button>
        </>
      }
    >
      {submit.error && <Banner variant="danger">{submit.error}</Banner>}

      <Select
        label="What is wrong with it"
        value={reason}
        onChange={(e) => setReason(e.target.value as ReportReason)}
        options={REPORT_REASONS.map((value) => ({
          value,
          label: REPORT_REASON_META[value].label,
        }))}
      />

      <Textarea
        label="Anything else"
        placeholder="Context helps a moderator make the right call."
        value={detail}
        onChange={(e) => setDetail(e.target.value)}
        maxLength={1000}
        rows={3}
        optional
      />
    </Dialog>
  );
}

interface WhisperResponse {
  stats: WhisperStat[];
  recent: Whisper[];
  pagination: { page: number; hasMore: boolean };
  minReviews: number;
}

const KIND = { course: 'Course', professor: 'Professor' } as const;

/** Out of five. A high rating is good news; a high difficulty or workload is not. */
function Marks({ rating, difficulty, workload }: { rating: number; difficulty: number; workload: number }) {
  const tone = (good: number) => (good >= 4 ? 'teal' : good <= 2 ? 'rose' : 'amber');
  return (
    <div className="row gap-2 wrap">
      <Chip tone={tone(rating)}>Rating {rating}/5</Chip>
      <Chip tone={tone(6 - difficulty)}>Difficulty {difficulty}/5</Chip>
      <Chip tone={tone(6 - workload)}>Workload {workload}/5</Chip>
    </div>
  );
}

export default function WhisperNetworkPage() {
  const toast = useToast();
  const [showAdd, setShowAdd] = useState(false);
  const [reporting, setReporting] = useState<string | null>(null);
  /** The one course or professor whose reviews are being read. */
  const [about, setAbout] = useState<{ name: string; kind: keyof typeof KIND } | null>(null);
  const query = useMemo(() => (about ? { about: about.name, kind: about.kind } : {}), [about]);
  const { data, error, refetch, mutate } = useApiQuery<WhisperResponse>('/api/whispers', query);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Whispers</h2>
          <p className={styles.pageSubtitle}>
            Anonymous course and professor reviews. Honest, not a pile-on.
          </p>
        </div>
        <Button icon={<Plus size={16} />} onClick={() => setShowAdd(true)}>
          Write a review
        </Button>
      </div>

      <Explain title="These name real people, so there are rules">
        Your name is never shown, but it is recorded, so a review that crosses into abuse can be taken down and acted on. Anonymity without that is
        just an unaccountable channel pointed at named staff. One review each for a course or professor, and an average only appears once{' '}
        {data?.minReviews ?? 3} people have written one.
      </Explain>

      <LoadProblem error={error} />

      {!data && !error && <div className="skeleton" style={{ height: 400 }} />}
      {data && (
        <>
          {!about && data.stats.length > 0 && (
            <section className={styles.section}>
              <h3 className={styles.sectionHead}>Elective cheat sheet</h3>
              <Rows label="Elective cheat sheet">
                {data.stats.map((stat) => (
                  <Row
                    key={`${stat.targetType}-${stat.targetName}`}
                    title={stat.targetName}
                    meta={<>{KIND[stat.targetType]} · <button type="button" aria-label={`Read ${pluralise(stat.count, 'review')} of ${stat.targetName}`} onClick={() => setAbout({ name: stat.targetName, kind: stat.targetType })}>Read {pluralise(stat.count, 'review')}</button></>}
                    wide
                    aside={<Marks rating={Number(stat.avgRating)} difficulty={Number(stat.avgDifficulty)} workload={Number(stat.avgWorkload)} />}
                  />
                ))}
              </Rows>
            </section>
          )}

          <section className={styles.section}>
            <div className="row gap-3 wrap">
              <h3 className={styles.sectionHead}>{about ? `About ${about.name}` : 'Recent whispers'}</h3>
              {about && <Button size="sm" variant="ghost" onClick={() => setAbout(null)}>Show everything</Button>}
            </div>
            {data.recent.length === 0 ? (
              <EmptyState
                art={<VolumeX size={40} strokeWidth={1.4} />}
                title="Silence"
                body="Nobody has written one yet. The batch choosing electives next term would thank you."
                action={<Button onClick={() => setShowAdd(true)}>Write a review</Button>}
              />
            ) : (
              <Rows label="Recent whispers">
                {data.recent.map((whisper) => (
                  <Row
                    key={whisper._id}
                    title={whisper.targetName}
                    meta={`${KIND[whisper.targetType]} · ${timeAgo(whisper.createdAt)}`}
                  >
                    <div style={{ marginTop: 'var(--s-2)' }}>
                      <Marks rating={whisper.rating} difficulty={whisper.difficulty} workload={whisper.workload} />
                    </div>
                    <p className={styles.whisperText}>{whisper.content}</p>
                    {/* These name real people. A takedown route has to be one
                        click away, not buried, or anonymity has no counterweight. */}
                    <button type="button" className={styles.commentAction} onClick={() => setReporting(whisper._id)}>
                      <Flag size={12} style={{ display: 'inline', marginRight: 4 }} />
                      Report this
                    </button>
                  </Row>
                ))}
              </Rows>
            )}
            <ShowMore {...nextPage('/api/whispers', query, { data, mutate }, 'recent')} />
          </section>
        </>
      )}

      {showAdd && (
        <AddWhisperDialog onClose={() => setShowAdd(false)} onDone={() => { setShowAdd(false); refetch(); }} />
      )}

      {reporting && (
        <ReportWhisperDialog
          whisperId={reporting}
          onClose={() => setReporting(null)}
          onDone={() => {
            setReporting(null);
            toast.success('Reported', 'A campus moderator will review it.');
          }}
        />
      )}
    </>
  );
}

function AddWhisperDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [targetName, setTargetName] = useState('');
  const [targetType, setTargetType] = useState<'course' | 'professor'>('course');
  const [rating, setRating] = useState('3');
  const [difficulty, setDifficulty] = useState('3');
  const [workload, setWorkload] = useState('3');
  const [content, setContent] = useState('');

  const submit = useAction(async () => {
    await api.post('/api/whispers', {
      targetName: targetName.trim(),
      targetType,
      rating: parseInt(rating, 10),
      difficulty: parseInt(difficulty, 10),
      workload: parseInt(workload, 10),
      content: content.trim(),
    });
    toast.success('Posted', 'Nobody on campus sees that it was you.');
    onDone();
  });

  const canSubmit = targetName && content.length >= 10;

  return (
    <Dialog
      open
      onClose={onClose}
      title="Write a review"
      description="Say what the next batch should know. Your name is not shown to anyone on campus. It is kept with the review, so that one that crosses into abuse can be taken down and acted on."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submit.pending}>Cancel</Button>
          <Button onClick={() => submit.run()} loading={submit.pending} disabled={!canSubmit}>
            Post without my name
          </Button>
        </>
      }
    >
      {submit.error && <Banner variant="danger">{submit.error}</Banner>}

      <div className={styles.checkGrid}>
        <Input label="Course or professor" placeholder="Corporate Finance" value={targetName} onChange={(e) => setTargetName(e.target.value)} autoFocus />
        <Select
          label="Type"
          value={targetType}
          onChange={(e) => setTargetType(e.target.value as 'course' | 'professor')}
          options={[
            { value: 'course', label: 'Course' },
            { value: 'professor', label: 'Professor' },
          ]}
        />
      </div>

      <div className={styles.checkGrid}>
        <Select label="Rating, out of 5" value={rating} onChange={(e) => setRating(e.target.value)} options={['1','2','3','4','5'].map(v => ({ value: v, label: v }))} />
        <Select label="Difficulty, out of 5" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} options={['1','2','3','4','5'].map(v => ({ value: v, label: v }))} />
        <Select label="Workload, out of 5" value={workload} onChange={(e) => setWorkload(e.target.value)} options={['1','2','3','4','5'].map(v => ({ value: v, label: v }))} />
      </div>

      <Textarea
        label="What it is really like"
        placeholder="Past papers cover most of the exam. The lectures follow the slides closely, so take it for the grade and not for the modelling."
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={4}
      />
    </Dialog>
  );
}
