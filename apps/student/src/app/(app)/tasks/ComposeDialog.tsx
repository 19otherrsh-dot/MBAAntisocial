'use client';

import { useState } from 'react';
import { Repeat, CalendarDays } from 'lucide-react';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Input, Select, Textarea } from '@campus/ui/Field';
import { Banner, Segmented } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { useAction, useNow } from '@campus/ui/client/hooks';
import { api } from '@campus/ui/client/api';
import {
  TASK_TYPES,
  TASK_TYPE_META,
  TASK_PRIORITIES,
  TASK_PRIORITY_META,
  RECURRENCE_PATTERNS,
  RECURRENCE_META,
  type TaskType,
  type TaskPriority,
  type RecurrencePattern,
} from '@campus/core/constants';
import { toDateTimeLocalValue } from '@campus/core/utils';
import styles from '../app.module.css';

export default function ComposeDialog({
  open,
  onClose,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const now = useNow();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [course, setCourse] = useState('');
  const [type, setType] = useState<TaskType>('assignment');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueAt, setDueAt] = useState('');
  const [recurring, setRecurring] = useState(false);
  const [recurrence, setRecurrence] = useState<RecurrencePattern>('daily');

  const create = useAction(async () => {
    await api.post('/api/tasks', {
      title: title.trim(),
      description: description.trim(),
      course: course.trim(),
      type,
      priority,
      dueAt: recurring || !dueAt ? null : new Date(dueAt).toISOString(),
      recurrence: recurring ? recurrence : null,
    });

    toast.success(recurring ? 'Habit added' : 'Task added');
    setTitle('');
    setDescription('');
    setCourse('');
    setDueAt('');
    setRecurring(false);
    onDone();
  });

  if (!open) return null;

  return (
    <Dialog
      open
      onClose={onClose}
      title={recurring ? 'Add a habit' : 'Add a task'}
      description={
        recurring
          ? 'Repeats on its own schedule and builds a history you can look back at.'
          : 'One thing, one deadline.'
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={create.pending}>
            Cancel
          </Button>
          <Button onClick={() => create.run()} loading={create.pending} disabled={!title.trim()}>
            {recurring ? 'Add habit' : 'Add task'}
          </Button>
        </>
      }
    >
      {create.error && <Banner variant="danger">{create.error}</Banner>}

      <Input
        label="What needs doing?"
        placeholder={recurring ? 'Read business news' : 'Marketing case submission'}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        maxLength={200}
        autoFocus
      />

      <Segmented
        ariaLabel="How often"
        value={recurring ? 'repeats' : 'once'}
        onChange={(how) => setRecurring(how === 'repeats')}
        options={[
          { value: 'once' as const, label: 'Once', icon: <CalendarDays size={14} /> },
          { value: 'repeats' as const, label: 'Repeats', icon: <Repeat size={14} /> },
        ]}
      />

      {recurring ? (
        <Select
          label="How often"
          value={recurrence}
          onChange={(event) => setRecurrence(event.target.value as RecurrencePattern)}
          options={RECURRENCE_PATTERNS.map((pattern) => ({
            value: pattern,
            label: RECURRENCE_META[pattern].label,
          }))}
          hint="An instance is generated for each day, so a missed one is visible rather than silently forgotten."
        />
      ) : (
        <Input
          label="Due"
          type="datetime-local"
          value={dueAt}
          onChange={(event) => setDueAt(event.target.value)}
          optional
          min={toDateTimeLocalValue(new Date(now - 86_400_000))}
        />
      )}

      <div className={styles.checkGrid}>
        <Select
          label="Type"
          value={type}
          onChange={(event) => setType(event.target.value as TaskType)}
          options={TASK_TYPES.map((value) => ({ value, label: TASK_TYPE_META[value].label }))}
        />
        <Select
          label="Priority"
          value={priority}
          onChange={(event) => setPriority(event.target.value as TaskPriority)}
          options={TASK_PRIORITIES.map((value) => ({
            value,
            label: TASK_PRIORITY_META[value].label,
          }))}
        />
      </div>

      <Input
        label="Course"
        placeholder="Marketing Management"
        value={course}
        onChange={(event) => setCourse(event.target.value)}
        optional
        maxLength={100}
      />

      <Textarea
        label="Notes"
        placeholder="Anything future-you will need at 2am the night before."
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        maxLength={2000}
        rows={3}
        optional
      />
    </Dialog>
  );
}
