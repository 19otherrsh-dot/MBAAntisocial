import { CalendarClock, GraduationCap, Library, ListChecks, MessagesSquare, Sparkles } from 'lucide-react';
import type { Point } from './sections';

/** What everyone gets, whatever they study. */
export const FOR_EVERYONE: readonly Point[] = [
  { icon: MessagesSquare, tone: 'rose', title: 'One feed, every field', body: 'Ask an engineer about your laptop and a designer about your poster. Newest first, no ranking. You choose who reads each post.' },
  { icon: CalendarClock, tone: 'violet', title: 'Seniors with a calendar', body: 'They publish when they are free and you book it. No cold messages, and both of you say how it went.' },
  { icon: GraduationCap, tone: 'amber', title: 'Alumni who offered', body: 'People from your own college who said yes to being asked: a question, fifteen minutes, or a referral.' },
  { icon: Library, tone: 'blue', title: 'Notes you can find again', body: 'Search by subject, teacher or semester. For notes and past papers, never for work that is still being marked.' },
  { icon: ListChecks, tone: 'teal', title: 'Every deadline in one list', body: 'Assignments, applications, competitions and habits, together, with a reminder before and not after.' },
  { icon: Sparkles, tone: 'slate', title: 'A little fun', body: 'Quests, streaks that forgive a bad day, and a mascot with opinions. The leaderboard is only for people who ask to be on it.' },
];
