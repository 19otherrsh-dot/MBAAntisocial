import Checklist, { type ChecklistItem } from '@campus/ui/Checklist';
import type { OfficeOverview } from '@/lib/records/service';

interface Step extends Omit<ChecklistItem, 'done'> {
  done: (data: OfficeOverview) => boolean;
}
/** What a new alumni office does first, in this order. Each knows from the data whether it has happened, so nobody ticks boxes. */
const STEPS: readonly Step[] = [
  { title: 'Bring in your list', why: 'Upload the spreadsheet you already have. You see what it does before anything changes.', href: '/office/import', action: 'Import', done: ({ counts }) => counts.records > 0 },
  { title: 'Say where replies go', why: 'People will answer your emails. Give an address someone reads.', href: '/office/settings', action: 'Settings', done: ({ replyTo }) => replyTo !== '' },
  { title: 'Say hello', why: 'Write one post, so the first people in do not find an empty room.', href: '/home', action: 'Write a post', done: ({ counts }) => counts.news > 0 },
  { title: 'Invite one batch', why: 'Start with one you know well, fix what they tell you about, then invite the rest.', href: '/office/email', action: 'Invite', done: ({ counts }) => counts.invited > 0 },
  { title: 'Put something in the calendar', why: 'A dinner or an online talk. It gives people a reason to come back.', href: '/organise', action: 'Plan an event', done: ({ counts }) => counts.events > 0 },
  { title: 'Find your first mentors', why: 'Ask three or four alumni you know to take requests from students.', href: '/office/guide#mentors', action: 'See how', done: ({ help }) => help.mentors > 0 },
];

export default function FirstSteps({ data }: { data: OfficeOverview }) {
  return <Checklist title="Getting started" items={STEPS.map((step) => ({ ...step, done: step.done(data) }))} />;
}
