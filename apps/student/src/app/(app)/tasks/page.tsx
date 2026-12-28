'use client';

import { useMemo, useState } from 'react';
import { Plus, Check, Trash2, Repeat, TriangleAlert, ListChecks, CalendarDays } from 'lucide-react';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { Chip, EmptyState, Segmented, Stat } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { useConfirm } from '@campus/ui/useConfirm';
import { useApiQuery, useNow } from '@campus/ui/client/hooks';
import { api } from '@campus/ui/client/api';
import { isLaterRepeat } from '@/lib/tasks/repeats';
import { TASK_TYPES, TASK_TYPE_META, RECURRENCE_META, type TaskType } from '@campus/core/constants';
import styles from '../app.module.css';
import ComposeDialog from './ComposeDialog';
import TaskGroup from './TaskGroup';
import type { Task, TaskResponse } from './types';

export default function TasksPage() {
  const toast = useToast();
  const { confirm, dialog: confirmDialog } = useConfirm();

  const [typeFilter, setTypeFilter] = useState<TaskType | 'all'>('all');
  const [composeOpen, setComposeOpen] = useState(false);

  const now = useNow();
  const { data, loading, error, refetch, mutate } = useApiQuery<TaskResponse>('/api/tasks');

  // Memoised so the fallbacks are referentially stable; a fresh `[]` each render
  // would invalidate every downstream memo.
  const tasks = useMemo(() => (data?.tasks ?? []).filter((task) => !isLaterRepeat(task, new Date(now))), [data, now]);
  const habits = useMemo(() => data?.habits ?? [], [data]);
  const summary = data?.summary;

  const filtered = useMemo(
    () => (typeFilter === 'all' ? tasks : tasks.filter((task) => task.type === typeFilter)),
    [tasks, typeFilter]
  );

  const { overdue, today, later, done } = useMemo(() => {
    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);

    const buckets = {
      overdue: [] as Task[],
      today: [] as Task[],
      later: [] as Task[],
      done: [] as Task[],
    };

    for (const task of filtered) {
      if (task.status === 'completed') {
        buckets.done.push(task);
      } else if (!task.dueAt) {
        buckets.later.push(task);
      } else {
        const due = new Date(task.dueAt).getTime();
        if (due < now) buckets.overdue.push(task);
        else if (due <= endOfToday.getTime()) buckets.today.push(task);
        else buckets.later.push(task);
      }
    }

    return buckets;
  }, [filtered, now]);

  const toggle = async (task: Task) => {
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';

    // Optimistic: a checkbox that waits on the network feels broken.
    mutate((current) => ({
      ...current,
      tasks: current.tasks.map((row) =>
        row._id === task._id ? { ...row, status: nextStatus } : row
      ),
    }));

    try {
      await api.patch('/api/tasks', { taskId: task._id, status: nextStatus });
      refetch();
    } catch (caught) {
      // Put it back the way it was rather than leaving a lie on screen.
      mutate((current) => ({
        ...current,
        tasks: current.tasks.map((row) =>
          row._id === task._id ? { ...row, status: task.status } : row
        ),
      }));
      toast.error('Could not update', caught instanceof Error ? caught.message : undefined);
    }
  };

  const remove = async (task: Task) => {
    const confirmed = await confirm({
      title: task.isTemplate ? 'Delete this habit?' : 'Delete this task?',
      body: task.isTemplate
        ? 'Future instances go too. Anything already completed stays in your history.'
        : undefined,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!confirmed) return;

    try {
      await api.delete('/api/tasks', { id: task._id });
      toast.success('Deleted');
      refetch();
    } catch (caught) {
      toast.error('Could not delete', caught instanceof Error ? caught.message : undefined);
    }
  };

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Tasks</h2>
          <p className={styles.pageSubtitle}>Assignments, exams, deadlines and habits, in one list.</p>
        </div>
        <Button icon={<Plus size={16} />} onClick={() => setComposeOpen(true)}>
          Add task
        </Button>
      </div>

      {summary && (summary.pending > 0 || summary.completed > 0) && (
        <div className={styles.statStrip}>
          <Stat value={summary.dueToday} label="Due today" tone={summary.dueToday > 0 ? 'amber' : undefined} />
          <Stat value={summary.overdue} label="Overdue" tone={summary.overdue > 0 ? 'rose' : undefined} />
          <Stat value={summary.pending} label="Open" />
          <Stat value={summary.completed} label="Completed" tone="teal" />
        </div>
      )}

      {habits.length > 0 && (
        <section className={styles.section}>
          <h3 className={styles.sectionHead}>
            <Repeat size={15} />
            Daily habits
            <span className={styles.sectionCount}>{habits.length}</span>
          </h3>
          <div className={styles.habitStrip}>
            {habits.map((habit) => (
              <span key={habit._id} className={styles.habitChip}>
                {habit.title}
                <Chip tone="teal">
                  {habit.recurrence ? RECURRENCE_META[habit.recurrence].label : 'Repeats'}
                </Chip>
                <button
                  onClick={() => remove(habit)}
                  aria-label={`Delete habit ${habit.title}`}
                  style={{ color: 'var(--text-muted)', display: 'flex' }}
                >
                  <Trash2 size={13} />
                </button>
              </span>
            ))}
          </div>
        </section>
      )}

      <div className={styles.toolbar}>
        <Segmented
          ariaLabel="Filter by task type"
          value={typeFilter}
          onChange={setTypeFilter}
          options={[
            { value: 'all' as const, label: 'All' },
            ...TASK_TYPES.map((type) => ({
              value: type,
              label: TASK_TYPE_META[type].label,
              count: tasks.filter((task) => task.type === type && task.status !== 'completed').length,
            })),
          ]}
        />
      </div>

      <LoadProblem error={error} />

      {loading ? (
        <div className={styles.cardList}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: 62 }} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          art={<ListChecks size={40} strokeWidth={1.4} />}
          title="Nothing on the list"
          body="Add what is actually due this week — assignments, a comp registration, the reading you keep postponing."
          action={<Button onClick={() => setComposeOpen(true)}>Add your first task</Button>}
        />
      ) : (
        <>
          <TaskGroup
            title="Overdue"
            icon={<TriangleAlert size={15} style={{ color: 'var(--danger)' }} />}
            tasks={overdue}
            onToggle={toggle}
            onDelete={remove}
          />
          <TaskGroup
            title="Today"
            icon={<CalendarDays size={15} style={{ color: 'var(--amber)' }} />}
            tasks={today}
            onToggle={toggle}
            onDelete={remove}
          />
          <TaskGroup
            title="Coming up"
            icon={<ListChecks size={15} />}
            tasks={later}
            onToggle={toggle}
            onDelete={remove}
          />
          <TaskGroup
            title="Completed"
            icon={<Check size={15} style={{ color: 'var(--teal)' }} />}
            tasks={done.slice(0, 20)}
            onToggle={toggle}
            onDelete={remove}
            collapsedNote={done.length > 20 ? `Showing 20 of ${done.length}` : undefined}
          />
        </>
      )}

      <ComposeDialog
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        onDone={() => {
          setComposeOpen(false);
          refetch();
        }}
      />

      {confirmDialog}
    </>
  );
}
