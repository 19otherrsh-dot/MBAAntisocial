'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowLeft, ArrowUp, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import type { UnitPage } from '@campus/core/lessons/college';
import { ENOUGH_PEOPLE } from '@campus/core/lessons/limits';
import { LEAST_QUESTIONS, LIMITS } from '@campus/core/lessons/write';
import { pluralise } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import Dialog from '@campus/ui/Dialog';
import { Banner, Chip, EmptyState } from '@campus/ui/Display';
import { Input, Switch } from '@campus/ui/Field';
import LoadProblem from '@campus/ui/LoadProblem';
import Menu from '@campus/ui/Menu';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { useConfirm } from '@campus/ui/useConfirm';
import { Row, Rows } from '@/components/rows/Rows';
import styles from '../../app.module.css';
import UnitDialog from '../UnitDialog';
import own from '../teaching.module.css';

/** One unit: its lessons in order, and whether students see it. */
export default function UnitView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const path = `/api/teaching/${id}`;
  const { data, error, refetch, mutate } = useApiQuery<UnitPage>(path);
  const [open, setOpen] = useState<'unit' | 'lesson' | null>(null);
  const { confirm, dialog } = useConfirm();
  const publish = useButtonAction(async (live: boolean) => { await api.patch(path, { live }); refetch(); });
  const change = useButtonAction(async (work: () => Promise<unknown>) => { await work(); refetch(); });

  if (!data) return error ? <><LoadProblem error={error} /><ButtonLink href="/teaching" variant="secondary">Back to lessons</ButtonLink></> : <div className="skeleton" style={{ height: 420 }} />;
  const { lessons, live, title } = data;
  const ready = lessons.some((lesson) => lesson.ready);

  const move = (from: number, by: -1 | 1) => {
    const order = lessons.map(({ key }) => key);
    [order[from], order[from + by]] = [order[from + by], order[from]];
    void change.run(() => api.patch(path, { order }));
  };
  const removeLesson = async ({ key, title: name }: UnitPage['lessons'][number]) => {
    if (await confirm({ title: `Delete ${name}?`, body: 'Its questions go with it. Students keep the XP they earned.', confirmLabel: 'Delete', destructive: true })) void change.run(() => api.delete(`${path}/lessons/${key}`));
  };
  const removeUnit = async () => {
    if (await confirm({ title: `Delete ${title}?`, body: `${pluralise(lessons.length, 'lesson')} and every question in it go for good.`, confirmLabel: 'Delete', destructive: true })) { await api.delete(path); router.push('/teaching'); }
  };

  return (
    <>
      <Link href="/teaching" className={own.back}><ArrowLeft size={15} aria-hidden /> All lessons</Link>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>{title}</h2>
          {data.about && <p className={styles.pageSubtitle}>{data.about}</p>}
        </div>
        <Menu label="More for this unit" items={[{ label: 'Name and fields', icon: <Pencil size={15} />, onSelect: () => setOpen('unit') }, { label: 'Delete the unit', icon: <Trash2 size={15} />, danger: true, onSelect: () => void removeUnit() }]} />
      </div>
      <div className={own.bar}>
        <Switch
          label={live ? 'On your students’ path' : 'Not on the path yet'} checked={live} disabled={publish.pending || (!live && !ready)} onChange={(on) => void publish.run(on)}
          hint={!ready ? `Ready once a lesson has ${LEAST_QUESTIONS} questions.` : live ? 'What you change here reaches them within a minute.' : 'Only staff see it. Try the lessons first, then switch it on.'}
        />
      </div>
      {lessons.length === 0 ? (
        <EmptyState title="No lessons yet" body="Five to eight questions make a good one. It should take about two minutes." action={<Button icon={<Plus size={16} />} onClick={() => setOpen('lesson')}>Add a lesson</Button>} />
      ) : (
        <>
          <Rows label="Lessons">
            {lessons.map((lesson, index) => (
              <Row
                key={lesson.key} name={lesson.title} lead={<span className={own.number} aria-hidden>{index + 1}</span>}
                title={<>{lesson.title} {!lesson.ready && <Chip tone="amber">Needs {pluralise(LEAST_QUESTIONS - lesson.exercises.length, 'more question')}</Chip>}</>}
                meta={[pluralise(lesson.exercises.length, 'question'), lesson.figures && (lesson.figures.people >= ENOUGH_PEOPLE ? `${lesson.figures.people} students have done it` : `under ${ENOUGH_PEOPLE} students so far`)].filter(Boolean).join(' · ')}
                aside={(
                  <div className="row gap-1">
                    <ButtonLink size="sm" variant="secondary" href={`/teaching/${id}/${lesson.key}`} aria-label={`Edit ${lesson.title}`}>Edit</ButtonLink>
                    <Menu label={`More for ${lesson.title}`} items={[
                      ...(lesson.exercises.length ? [{ label: 'Try it', icon: <Play size={15} />, onSelect: () => router.push(`/learn/try/${id}/${lesson.key}`) }] : []),
                      ...(index > 0 ? [{ label: 'Move up', icon: <ArrowUp size={15} />, onSelect: () => move(index, -1) }] : []),
                      ...(index < lessons.length - 1 ? [{ label: 'Move down', icon: <ArrowDown size={15} />, onSelect: () => move(index, 1) }] : []),
                      { label: 'Delete', icon: <Trash2 size={15} />, danger: true, onSelect: () => void removeLesson(lesson) },
                    ]} />
                  </div>
                )}
              />
            ))}
          </Rows>
          {lessons.length < LIMITS.lessons && <div><Button variant="secondary" icon={<Plus size={16} />} onClick={() => setOpen('lesson')}>Add a lesson</Button></div>}
        </>
      )}
      {open === 'unit' && <UnitDialog unit={data} onClose={() => setOpen(null)} onSave={async ({ title: name, about, portals }) => { await api.put(path, { title: name, about, portals }); setOpen(null); refetch(); }} />}
      {open === 'lesson' && <NewLesson path={path} onClose={() => setOpen(null)} onMade={(key, name) => { mutate((unit) => ({ ...unit, lessons: [...unit.lessons, { key, title: name, exercises: [], ready: false, figures: null }] })); router.push(`/teaching/${id}/${key}`); }} />}
      {dialog}
    </>
  );
}

function NewLesson({ path, onClose, onMade }: { path: string; onClose: () => void; onMade: (key: string, title: string) => void }) {
  const [title, setTitle] = useState('');
  const make = useAction(async () => onMade((await api.post<{ key: string }>(path, { title })).key, title.trim()));
  return (
    <Dialog open onClose={onClose} title="New lesson" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={make.pending} disabled={!title.trim()} onClick={() => void make.run()}>Create it</Button></>}>
      <div className="stack gap-4">
        {make.error && <Banner variant="danger">{make.error}</Banner>}
        <Input label="Name" autoFocus maxLength={60} placeholder="What the first round is like" value={title} onChange={(event) => setTitle(event.target.value)} />
      </div>
    </Dialog>
  );
}
