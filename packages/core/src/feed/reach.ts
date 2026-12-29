import { recordAudit } from '../audit';
import { PLATFORM } from '../billing/platform';
import { institutes } from '../institutes/directory';
import type { FeedReach } from '../models/Institute';
import PlatformSettings from '../models/PlatformSettings';
import { forget, remember } from '../cache';

/**
 * Which colleges share a feed.
 *
 * At first one feed holds every college, because a feed with nobody in it is
 * no use. As colleges fill up, each can be given its own, or all of them can at
 * once. Both are settings: no post changes, so what someone wrote for their
 * college is never shown wider, whichever way the switch goes.
 */
export const feedIsOpen = (): Promise<boolean> =>
  remember(SETTING, 15_000, async () => (await PlatformSettings.findOne({ key: 'platform' }).select('feedOpen').lean())?.feedOpen ?? true);
const SETTING = 'platform:feed';

/** A demo college keeps to itself, whatever its setting says. */
const shares = ({ feed, demo }: { feed: FeedReach; demo: boolean }, open: boolean): boolean => !demo && (feed === 'platform' ? open : feed === 'open');

/** The colleges a college shares a feed with, itself included, or null when it keeps to itself. */
export async function sharedFeedOf(campus: string): Promise<string[] | null> {
  const [open, all] = await Promise.all([feedIsOpen(), institutes.list()]);
  const sharing = all.filter((institute) => institute.status === 'active' && shares(institute, open)).map(({ key }) => key);
  return sharing.includes(campus) ? sharing : null;
}

export async function setFeedOpen(by: { id: string; name: string }, open: boolean): Promise<void> {
  await PlatformSettings.updateOne({ key: 'platform' }, { $set: { feedOpen: open } }, { upsert: true });
  forget(SETTING);
  await recordAudit({ actor: { ...by, role: 'operator', campus: PLATFORM }, action: 'platform.feed', target: { type: 'platform', label: 'Feed' }, detail: { open } });
}
