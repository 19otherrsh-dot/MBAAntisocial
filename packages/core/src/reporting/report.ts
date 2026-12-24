import { eventFigures } from './gatherings';
import { freshnessFigures } from './freshness';
import { givingFigures } from './giving';
import { answered, helpFigures, REPLY_DAYS } from './helping';
import { joinedByMonth, joinedWithin, reachFigures } from './reach';
import { activeWithin, returned, RETURN_DAYS } from './returning';
import { daysBefore, matured, percentOf, type Share, type Span } from './span';

export const PERIODS = { 30: 'Last 30 days', 90: 'Last 3 months', 365: 'Last 12 months' } as const;
export type Period = keyof typeof PERIODS;
export const PERIOD_IDS = Object.keys(PERIODS).map(Number) as [Period, ...Period[]];

/** How the college is doing with its alumni. Counts only: nobody is named, and nobody can be worked out from it by name. */
export async function officeReport(campus: string, period: Period, now = new Date()) {
  const span: Span = { from: daysBefore(now, period), to: now };
  const [reach, months, joined, active, cameBack, help, replied, events, giving, freshness] = await Promise.all([
    reachFigures(campus), joinedByMonth(campus, now), joinedWithin(campus, span), activeWithin(campus, 30, now),
    returned(campus, matured(span, RETURN_DAYS)), helpFigures(campus, span), answered(campus, matured(span, REPLY_DAYS)),
    eventFigures(campus, span), givingFigures(campus, span), freshnessFigures(campus, now),
  ]);
  return {
    at: now, period,
    reach: { ...reach.total, batches: reach.batches, months, joinedInPeriod: joined },
    members: { all: freshness.membersChecked.of, active, returned: cameBack },
    help: { ...help, replied }, events, giving, freshness,
  };
}
export type OfficeReport = Awaited<ReturnType<typeof officeReport>>;

const share = (label: string, value: Share): [string, number | string, number | string] => [label, value.count, percentOf(value) === null ? '' : `${percentOf(value)}% of ${value.of}`];

/** The same report as rows, for a spreadsheet. */
export function reportRows({ at, period, reach, members, help, events, giving, freshness }: OfficeReport): Array<Array<string | number>> {
  const days = PERIODS[period].toLowerCase();
  return [
    ['Alumni report', at.toISOString().slice(0, 10), PERIODS[period]],
    [],
    ['Reach', 'Number', 'Share'],
    ['On the list', reach.listed], share('With a working email', { count: reach.reachable, of: reach.listed }), ['Invited', reach.invited],
    share('Joined', { count: reach.joined, of: reach.listed }), share('Joined, of those with a working email', { count: reach.reachableJoined, of: reach.reachable }), [`Joined, ${days}`, reach.joinedInPeriod],
    [],
    ['Members', 'Number', 'Share'],
    ['Members', members.all], share('Here in the last 30 days', { count: members.active, of: members.all }), share(`Came back within ${RETURN_DAYS} days of joining`, members.returned),
    [],
    [`Help for students, ${days}`, 'Number', 'Share'],
    ['Alumni taking requests', help.mentors], ['Requests', help.asked], share(`Answered within ${REPLY_DAYS} days`, help.replied), [`Waiting more than ${REPLY_DAYS} days`, help.overdue], ['Sessions held', help.sessions], ['Referrals made', help.referred],
    [],
    [`Events, ${days}`, 'Number'],
    ['Held', events.held], ['Booked', events.booked], ['Checked in', events.came], ['Different alumni', events.alumni], ['Coming up', events.ahead],
    [],
    [`Giving, ${days}`, 'Number'],
    ['Raised (₹)', giving.raised / 100], ['Gifts', giving.gifts], ['Different people', giving.givers], ['Appeals open', giving.open], ['Promises going on', giving.promised],
    [],
    ['The list', 'Number', 'Share'],
    share('With an email', freshness.email), share('With an employer', freshness.employer), share('With a city', freshness.city), share('Members who checked their details in the last year', freshness.membersChecked), ['Last import', freshness.lastImportAt?.toISOString().slice(0, 10) ?? 'Never'],
    [],
    ['Batches', 'On the list', 'With a working email', 'Invited', 'Joined'],
    ...reach.batches.map((batch) => [`${batch.from} to ${batch.to}`, batch.listed, batch.reachable, batch.invited, batch.joined]),
  ];
}
