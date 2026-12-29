import { institutes } from './directory';

/**
 * A demo college is one with made-up people in it, for showing to a college
 * that is thinking about joining. It keeps to itself in both directions:
 * nobody real ever meets someone made up, and whoever is being shown the demo
 * never sees a real person from another college.
 *
 * Its own feed, no bill and no real bulk email follow from the same flag, in
 * `feed/reach.ts`, `billing/state.ts` and the alumni app's mail job.
 */
const demoKeys = async (): Promise<string[]> => (await institutes.list()).filter(({ demo }) => demo).map(({ key }) => key);

/** Of what is open to every college, where it may come from for someone at `campus`. Goes into a query on a `campus` field. */
export async function openTo(campus: string): Promise<{ campus?: string | { $nin: string[] } }> {
  const demos = await demoKeys();
  if (demos.includes(campus)) return { campus };
  return demos.length > 0 ? { campus: { $nin: demos } } : {};
}

/** Whether people at these two colleges may meet at all. */
export async function mayMeet(one: string, other: string): Promise<boolean> {
  if (one === other) return true;
  const demos = await demoKeys();
  return !demos.includes(one) && !demos.includes(other);
}
