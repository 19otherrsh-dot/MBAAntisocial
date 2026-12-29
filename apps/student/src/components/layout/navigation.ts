import {
  Home,
  CalendarClock,
  ListChecks,
  Library,
  Trophy,
  MessagesSquare,
  MessageCircle,
  Briefcase,
  Target,
  BookOpen,
  Swords,
  ShieldCheck,
  Building2,
  Building,
  CalendarRange,
  MessageSquare,
  Bot,
  FileText,
  ScrollText,
  Speech,
  Layers,
  TrendingUp,
  BookUser,
  VolumeX,
  Handshake,
  LayoutGrid,
  Settings,
  Globe,
  HeartHandshake,
  UsersRound,
  Gift,
  GraduationCap,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import { APPS } from '@campus/core/apps';
import type { Portal, Words } from '@campus/core/portals';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** One line shown where there is room to explain: the "More" sheet and quick find. */
  hint?: string;
  /** Other words people look for it by, for quick find. */
  also?: string;
  /** What a portal calls it, and says about it, instead. */
  word?: keyof Words;
  hintWord?: keyof Words;
  /** Only rendered for moderators and admins. */
  moderatorOnly?: boolean;
  /** Only rendered for institute staff reading the campus report. */
  staffOnly?: boolean;
  /** Only rendered for institute administrators. */
  adminOnly?: boolean;
  /** Only rendered for the people who run the platform. */
  operatorOnly?: boolean;
  /** Only rendered for someone who can ask their college's alumni for help. */
  askerOnly?: boolean;
  /** For whoever studies here. Staff run the place, so their menu does without it. */
  studentOnly?: boolean;
  /** Shows the unread-messages dot. */
  showsUnreadMessages?: boolean;
}

export type SectionKey = 'today' | 'placements' | 'prep' | 'campus' | 'institute';

export interface NavGroup {
  key: SectionKey;
  label: string;
  word?: keyof Words;
  items: NavItem[];
}

/**
 * One navigation definition, consumed by the sidebar, the mobile tab bar, and
 * the "More" sheet, so they can never disagree about what exists.
 *
 * Grouped by what a student is trying to do rather than listed flat: a column
 * of thirty peers is a menu nobody reads. What people open every day is first
 * and has no heading; the other groups fold away. What someone looks after for
 * their college comes straight after it, for the few who look after anything.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    key: 'today',
    label: '',
    items: [
      { href: '/home', label: 'Home', icon: Home, hint: 'Your path, or what needs you', also: 'learn lessons path dashboard' },
      { href: '/today', studentOnly: true, label: 'Today', icon: Sun, hint: 'What is due, and what is booked', also: 'plan deadlines dashboard' },
      { href: '/feed', label: 'Feed', icon: MessagesSquare, hint: 'Every field, newest first', also: 'posts ask discussion' },
      { href: '/messages', label: 'Messages', icon: MessageCircle, hint: 'Threads after a session', also: 'chat inbox', showsUnreadMessages: true },
      { href: '/path', studentOnly: true, label: 'Quests', icon: Gift, hint: 'Quests, streak, level, achievements', also: 'xp goal badges chest path milestones' },
    ],
  },
  {
    key: 'institute',
    label: 'Institute',
    items: [
      { href: '/campus', label: 'Campus report', icon: Building2, staffOnly: true, hint: 'Is this batch prepared?' },
      { href: '/teaching', label: 'Lessons', icon: GraduationCap, staffOnly: true, hint: 'Write your own, and see what is hard', also: 'teach course quiz' },
      { href: '/moderation', label: 'Moderation', icon: ShieldCheck, moderatorOnly: true, hint: 'The report queue' },
      { href: '/admin', label: 'Admin', icon: Settings, adminOnly: true, hint: 'People, roles, calendar, audit log' },
      { href: '/platform', label: 'Platform', icon: Globe, operatorOnly: true, hint: 'Colleges, limits, background work' },
    ],
  },
  {
    key: 'placements',
    label: 'Placements', word: 'careers',
    items: [
      { href: '/season', label: 'Season', icon: CalendarRange, hint: 'The countdown, and who comes when', also: 'calendar campus visits' },
      { href: '/pipeline', studentOnly: true, label: 'Pipeline', icon: Target, hint: 'Your applications, round by round', also: 'applications shortlist offers track' },
      { href: '/companies', label: 'Companies', word: 'employers', icon: Building, hint: 'Everything your campus knows, one by one' },
      { href: '/intel', label: 'Interview intel', icon: BookOpen, hint: 'What panels asked your campus', also: 'questions' },
      { href: '/offer-intel', label: 'Offer intel', icon: TrendingUp, hint: 'Anonymous pay benchmarks', also: 'salary ctc stipend' },
      { href: '/black-book', studentOnly: true, label: 'Black book', icon: BookUser, hint: 'Your private contact list', also: 'contacts network crm' },
      { href: '/jobs', label: 'Opportunities', icon: Briefcase, hint: 'Clubs, TAs, live projects', also: 'jobs internships research' },
      { href: '/referrals', label: 'Referrals', icon: HeartHandshake, askerOnly: true, hint: 'Jobs alumni can put you forward for' },
    ],
  },
  {
    key: 'prep',
    label: 'Prep',
    items: [
      { href: '/sessions', studentOnly: true, label: 'Mock prep', word: 'mocks', hintWord: 'mocksHint', icon: CalendarClock },
      { href: '/mentors', label: 'Alumni mentors', icon: UsersRound, askerOnly: true, hint: 'Fifteen minutes, or a few months' },
      { href: '/practice', studentOnly: true, label: 'Group practice', icon: Speech, hint: 'Against a clock, with classmates', also: 'gd case discussion' },
      { href: '/cards', studentOnly: true, label: 'Flashcards', icon: Layers, hint: 'A few minutes a day, and it sticks', also: 'cards decks revise' },
      { href: '/ai-interview', studentOnly: true, label: 'AI interview', word: 'aiPractice', icon: Bot, hint: 'Warm up against your campus’s questions' },
      { href: '/cv', studentOnly: true, label: 'CV studio', icon: ScrollText, hint: 'One CV, a version for each kind of job', also: 'resume' },
      { href: '/resume-roast', studentOnly: true, label: 'Resume roast', icon: FileText, hint: 'A line-by-line teardown', also: 'cv review' },
      { href: '/tasks', studentOnly: true, label: 'Tasks', icon: ListChecks, hint: 'Deadlines and daily habits', also: 'todo assignments exams' },
      { href: '/comps', label: 'Competitions', word: 'contests', hintWord: 'contestsHint', icon: Swords },
    ],
  },
  {
    key: 'campus',
    label: 'Campus',
    items: [
      { href: '/rooms', studentOnly: true, label: 'Study rooms', icon: MessageSquare, hint: 'Live rooms that close by themselves', also: 'chat' },
      { href: '/resources', label: 'Resources', icon: Library, hint: 'Notes your batch shared', also: 'past papers slides files' },
      { href: '/whisper-network', label: 'Whispers', icon: VolumeX, hint: 'Anonymous course reviews', also: 'professors electives' },
      { href: '/syndicate', studentOnly: true, label: 'The Syndicate', icon: Handshake, hint: 'Split a subscription or a cab', also: 'share cost' },
      { href: '/leaderboard', studentOnly: true, label: 'Standings', icon: Trophy, hint: 'Karma, if you opted in', also: 'leaderboard league rank' },
    ],
  },
];

export interface Tab {
  label: string;
  icon: LucideIcon;
  /** Where the tab goes. Null for "More", which opens a sheet instead. */
  href: string | null;
  /** The tab lights up for any page in these sections. "More" does for whatever is left. */
  sections: SectionKey[];
  /** Single pages it lights up for as well, wherever the menu keeps them. */
  pages?: string[];
}

/**
 * The mobile tab bar: five targets, the most a thumb can reliably hit. Quests
 * are not one of them because the scoreboard above every page opens them.
 */
const HOME: Tab = { label: 'Home', icon: Home, href: '/home', sections: [] };
const FEED: Tab = { label: 'Feed', icon: MessagesSquare, href: '/feed', sections: [] };
const SEASON: Tab = { label: 'Season', icon: CalendarRange, href: '/season', sections: [] };
const REPORT: Tab = { label: 'Report', icon: Building2, href: '/campus', sections: ['institute'] };
const MORE: Tab = { label: 'More', icon: LayoutGrid, href: null, sections: [] };

const STUDENT_TABS: Tab[] = [
  // Home is where lessons are, and leads to every other way to practise.
  { ...HOME, sections: ['prep'], pages: ['/path'] },
  { label: 'Today', icon: Sun, href: '/today', sections: [], pages: ['/tasks'] },
  FEED,
  { label: 'Pipeline', icon: Target, href: '/pipeline', sections: ['placements'] },
  MORE,
];
const OFFICE_TABS: Tab[] = [HOME, FEED, SEASON, REPORT, MORE];
const ADMIN_TABS: Tab[] = [HOME, FEED, SEASON, { label: 'Admin', icon: Settings, href: '/admin', sections: ['institute'] }, MORE];

export const tabsFor = ({ isStaff, isAdmin }: Looker): Tab[] => (isAdmin ? ADMIN_TABS : isStaff ? OFFICE_TABS : STUDENT_TABS);

/** The tab to light up: the page's own, else the one its section is under. Whatever has neither was reached through "More". */
export function tabAt(tabs: readonly Tab[], pathname: string): Tab | undefined {
  const section = sectionForPath(pathname);
  return tabs.find(({ href, pages = [] }) => [href, ...pages].some((page) => page && isActive(pathname, page))) ?? tabs.find(({ sections }) => section !== null && sections.includes(section));
}

const ALL_ITEMS = NAV_GROUPS.flatMap((group) => group.items.map((item) => ({ item, group })));

function matchPath(pathname: string) {
  return ALL_ITEMS.filter(
    ({ item }) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  ).sort((a, b) => b.item.href.length - a.item.href.length)[0];
}

export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Which section the current page belongs to, for lighting up a tab. */
export function sectionForPath(pathname: string): SectionKey | null {
  return matchPath(pathname)?.group.key ?? null;
}

/** What decides who gets to see which page in the menu. */
export interface Looker {
  canModerate: boolean;
  isStaff: boolean;
  isAdmin?: boolean;
  isOperator?: boolean;
  canAsk?: boolean;
}

/** Whether a nav item is visible to this viewer. */
export function canSee(item: NavItem, viewer: Looker): boolean {
  return (
    (!item.studentOnly || !viewer.isStaff) &&
    (!item.moderatorOnly || viewer.canModerate) &&
    (!item.staffOnly || viewer.isStaff) &&
    (!item.adminOnly || Boolean(viewer.isAdmin)) &&
    (!item.operatorOnly || Boolean(viewer.isOperator)) &&
    (!item.askerOnly || Boolean(viewer.canAsk))
  );
}

/** The menu as one portal words it, without the pages that make no sense there. */
export const menuFor = ({ words, without }: Pick<Portal, 'words' | 'without'>): NavGroup[] =>
  NAV_GROUPS.map((group) => ({
    ...group,
    label: group.word ? words[group.word] : group.label,
    items: group.items.filter((item) => !without.includes(item.href)).map((item) => ({
      ...item, label: item.word ? words[item.word] : item.label, hint: item.hintWord ? words[item.hintWord] : item.hint,
    })),
  }));

/** Page title for the top bar, matched longest-prefix-first. */
export function titleForPath(pathname: string, { words }: Pick<Portal, 'words'>): string {
  const match = matchPath(pathname);
  if (match) return match.item.word ? words[match.item.word] : match.item.label;
  if (pathname.startsWith('/profile')) return 'Profile';
  if (pathname.startsWith('/hidden')) return 'Something of yours';
  if (pathname.startsWith('/onboarding')) return 'Welcome';
  return APPS.student.name;
}
