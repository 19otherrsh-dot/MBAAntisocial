'use client';

import { Check, Trash2, Repeat } from 'lucide-react';
import { Chip } from '@campus/ui/Display';
import { TASK_TYPE_META, TASK_PRIORITY_META } from '@campus/core/constants';
import { cn, describeDeadline, formatDayLabel } from '@campus/core/utils';
import styles from '../app.module.css';
import type { Task } from './types';

const URGENCY_CLASS = {
  none: styles.dueSafe,
  safe: styles.dueSafe,
  soon: styles.dueSoon,
  urgent: styles.dueUrgent,
  overdue: styles.dueOverdue,
} as const;

export default function TaskGroup({
  title,
  icon,
  tasks,
  onToggle,
  onDelete,
  collapsedNote,
}: {
  title: string;
  icon: React.ReactNode;
  tasks: Task[];
  onToggle: (task: Task) => void;
  onDelete: (task: Task) => void;
  collapsedNote?: string;
}) {
  if (tasks.length === 0) return null;

  return (
    <section className={styles.section}>
      <h3 className={styles.sectionHead}>
        {icon}
        {title}
        <span className={styles.sectionCount}>{tasks.length}</span>
      </h3>
      <div className={cn(styles.board, title === 'Overdue' && styles.boardLate)}>
        {tasks.map((task) => (
          <TaskRow key={task._id} task={task} onToggle={onToggle} onDelete={onDelete} />
        ))}
      </div>
      {collapsedNote && <p className="dim" style={{ fontSize: 'var(--t-xs)' }}>{collapsedNote}</p>}
    </section>
  );
}

function TaskRow({
  task,
  onToggle,
  onDelete,
}: {
  task: Task;
  onToggle: (task: Task) => void;
  onDelete: (task: Task) => void;
}) {
  const done = task.status === 'completed';
  const deadline = describeDeadline(task.dueAt);
  const typeMeta = TASK_TYPE_META[task.type];
  const priorityMeta = TASK_PRIORITY_META[task.priority];

  return (
    <div
      className={cn(styles.taskRow, done && styles.taskDone)}
    >
      <button
        className={cn(styles.taskCheck, done && styles.taskCheckDone)}
        onClick={() => onToggle(task)}
        role="checkbox"
        aria-checked={done}
        aria-label={done ? `Mark "${task.title}" as not done` : `Mark "${task.title}" as done`}
      >
        <Check size={13} strokeWidth={3} />
      </button>

      <div className={styles.taskBody}>
        <div className={styles.taskTitle}>{task.title}</div>
        <div className={styles.taskMeta}>
          <Chip tone={typeMeta.tone}>{typeMeta.label}</Chip>
          {task.course && <Chip outline>{task.course}</Chip>}
          {task.priority !== 'medium' && (
            <Chip tone={priorityMeta.tone}>{priorityMeta.label} priority</Chip>
          )}
          {task.recurrenceParent && (
            <Chip outline icon={<Repeat size={11} />}>
              Habit
            </Chip>
          )}
          {task.dueAt && !done && (
            <span className={cn(styles.taskDue, URGENCY_CLASS[deadline.urgency])}>
              {deadline.text} · {formatDayLabel(task.dueAt)}
            </span>
          )}
        </div>
      </div>

      <button
        className={styles.taskDelete}
        onClick={() => onDelete(task)}
        aria-label={`Delete "${task.title}"`}
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}
