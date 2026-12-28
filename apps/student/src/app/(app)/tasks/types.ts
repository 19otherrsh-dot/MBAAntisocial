import { type TaskType, type TaskPriority, type RecurrencePattern } from '@campus/core/constants';

export interface Task {
  _id: string;
  title: string;
  description: string;
  course: string;
  type: TaskType;
  priority: TaskPriority;
  status: 'pending' | 'in_progress' | 'completed';
  dueAt?: string;
  recurrence?: RecurrencePattern;
  recurrenceParent?: string;
  isTemplate: boolean;
}

export interface TaskResponse {
  tasks: Task[];
  habits: Task[];
  summary: { pending: number; completed: number; overdue: number; dueToday: number };
}
